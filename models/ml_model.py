"""
Dynamic Machine Learning Model Engine
"""

import os
import json
import logging
from pathlib import Path
import pandas as pd
import numpy as np
import joblib
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    r2_score, mean_squared_error
)

logger = logging.getLogger(__name__)

# Maximum rows used for training to guarantee sub-second fit performance
MAX_TRAIN_SAMPLES = 25000

class DynamicMLModel:
    """Dynamic Machine Learning Pipeline for Auto-Loaded Datasets"""

    def __init__(self, model_dir="models_cache"):
        self.model_dir = Path(model_dir)
        self.model_dir.mkdir(parents=True, exist_ok=True)
        self.model_path = self.model_dir / "trained_model.joblib"
        self.meta_path = self.model_dir / "model_metadata.json"

        self.model = None
        self.task_type = "classification"  # 'classification' or 'regression'
        self.target_column = None
        self.feature_columns = []
        self.encoders = {}
        self.scaler = None
        self.metrics = {}
        self.feature_importances = {}
        self.is_trained = False

        # Attempt to load existing model from cache
        self.load_model()

    def auto_detect_target(self, df):
        """Automatically detects the target column from the dataframe."""
        cols = list(df.columns)
        lowered = [c.lower() for c in cols]

        # Check for explicit keywords
        for idx, col in enumerate(lowered):
            if any(k in col for k in ['target', 'label', 'class', 'output', 'y', 'price', 'response', 'delta']):
                return cols[idx]

        # Default to the last column
        return cols[-1]

    def preprocess_and_fit(self, df, target_col=None):
        """
        Preprocesses dataframe dynamically and fits an appropriate Scikit-Learn model.
        Uses sub-sampling for large datasets to keep training time under 1 second.
        """
        if df is None or df.empty:
            raise ValueError("Cannot train model on empty DataFrame.")

        # Sub-sample dataset if extremely large (e.g. 3.7M rows)
        if len(df) > MAX_TRAIN_SAMPLES:
            logger.info(f"Sub-sampling dataset from {len(df):,} rows to {MAX_TRAIN_SAMPLES:,} rows for rapid training...")
            data = df.sample(n=MAX_TRAIN_SAMPLES, random_state=42).copy()
        else:
            data = df.copy()

        # 1. Clean missing values safely based on column dtype
        for col in data.columns:
            if pd.api.types.is_numeric_dtype(data[col]):
                med = data[col].median()
                data[col] = data[col].fillna(med if not pd.isna(med) else 0)
            else:
                mode_val = data[col].mode()
                data[col] = data[col].fillna(mode_val.iloc[0] if not mode_val.empty else "Unknown")

        # 2. Select Target Column
        if target_col and target_col in data.columns:
            self.target_column = target_col
        else:
            self.target_column = self.auto_detect_target(data)

        logger.info(f"Selected target column for ML training: '{self.target_column}'")

        # 3. Determine Task Type
        y_raw = data[self.target_column]
        unique_count = len(y_raw.unique())
        if not pd.api.types.is_numeric_dtype(y_raw) or unique_count <= 20:
            self.task_type = "classification"
        else:
            self.task_type = "regression"

        logger.info(f"Detected task type: '{self.task_type}'")

        # Encode target if non-numeric
        self.encoders = {}
        if not pd.api.types.is_numeric_dtype(y_raw):
            target_le = LabelEncoder()
            y = target_le.fit_transform(y_raw.astype(str))
            self.encoders[self.target_column] = target_le
        else:
            y = y_raw.values

        # 4. Feature Selection & Encoding
        X_df = data.drop(columns=[self.target_column])
        self.feature_columns = list(X_df.columns)

        X_processed = pd.DataFrame()

        for col in self.feature_columns:
            series = X_df[col]
            if not pd.api.types.is_numeric_dtype(series):
                le = LabelEncoder()
                X_processed[col] = le.fit_transform(series.astype(str))
                self.encoders[col] = le
            else:
                X_processed[col] = series.values

        # 5. Train / Test Split
        if len(X_processed) < 5:
            raise ValueError("Insufficient rows for model training (at least 5 required).")

        X_train, X_test, y_train, y_test = train_test_split(
            X_processed, y, test_size=0.2, random_state=42
        )

        # 6. Fit Fast RandomForest Model (50 trees)
        if self.task_type == "classification":
            self.model = RandomForestClassifier(n_estimators=50, max_depth=12, random_state=42, n_jobs=-1)
            self.model.fit(X_train, y_train)
            y_pred = self.model.predict(X_test)

            acc = accuracy_score(y_test, y_pred)
            prec = precision_score(y_test, y_pred, average='weighted', zero_division=0)
            rec = recall_score(y_test, y_pred, average='weighted', zero_division=0)
            f1 = f1_score(y_test, y_pred, average='weighted', zero_division=0)

            self.metrics = {
                "accuracy": round(float(acc) * 100, 2),
                "precision": round(float(prec) * 100, 2),
                "recall": round(float(rec) * 100, 2),
                "f1_score": round(float(f1) * 100, 2),
                "samples_trained": len(X_train),
                "samples_tested": len(X_test)
            }
        else:
            self.model = RandomForestRegressor(n_estimators=50, max_depth=12, random_state=42, n_jobs=-1)
            self.model.fit(X_train, y_train)
            y_pred = self.model.predict(X_test)

            r2 = r2_score(y_test, y_pred)
            mse = mean_squared_error(y_test, y_pred)

            self.metrics = {
                "r2_score": round(float(r2), 4),
                "mse": round(float(mse), 4),
                "rmse": round(float(np.sqrt(mse)), 4),
                "samples_trained": len(X_train),
                "samples_tested": len(X_test)
            }

        # 7. Extract Feature Importances
        if hasattr(self.model, 'feature_importances_'):
            importances = self.model.feature_importances_
            self.feature_importances = {
                col: round(float(imp), 4)
                for col, imp in zip(self.feature_columns, importances)
            }

        self.is_trained = True
        self.save_model()
        logger.info(f"Model successfully trained. Metrics: {self.metrics}")
        return self.metrics

    def predict(self, input_data):
        """
        Makes predictions on input dictionary of features.
        """
        if not self.is_trained:
            self.load_model()
            if not self.is_trained:
                raise ValueError("Model is not trained yet.")

        input_dict = {}
        for col in self.feature_columns:
            val = input_data.get(col, None)
            if val is None:
                val = 0  # Default fallback
            
            # Apply encoder if non-numeric feature
            if col in self.encoders:
                le = self.encoders[col]
                str_val = str(val)
                if str_val in le.classes_:
                    input_dict[col] = le.transform([str_val])[0]
                else:
                    input_dict[col] = 0
            else:
                try:
                    input_dict[col] = float(val)
                except ValueError:
                    input_dict[col] = 0.0

        X_input = pd.DataFrame([input_dict])[self.feature_columns]

        raw_pred = self.model.predict(X_input)[0]

        # Decode output prediction if target was encoded
        if self.target_column in self.encoders:
            le_target = self.encoders[self.target_column]
            predicted_label = str(le_target.inverse_transform([int(raw_pred)])[0])
        else:
            predicted_label = str(round(float(raw_pred), 4)) if isinstance(raw_pred, (np.number, float)) else str(raw_pred)

        # Get probabilities if available
        probabilities = {}
        if hasattr(self.model, 'predict_proba'):
            try:
                proba = self.model.predict_proba(X_input)[0]
                classes = self.model.classes_
                if self.target_column in self.encoders:
                    classes = self.encoders[self.target_column].inverse_transform(classes)
                for cls, p in zip(classes, proba):
                    probabilities[str(cls)] = round(float(p) * 100, 2)
            except Exception as e:
                logger.warning(f"Could not compute probabilities: {e}")

        return {
            "prediction": predicted_label,
            "raw_prediction": float(raw_pred) if isinstance(raw_pred, (np.number, int, float)) else str(raw_pred),
            "task_type": self.task_type,
            "probabilities": probabilities,
            "target_column": self.target_column
        }

    def save_model(self):
        """Serializes trained model and metadata."""
        joblib.dump(self.model, self.model_path)
        meta = {
            "task_type": self.task_type,
            "target_column": self.target_column,
            "feature_columns": self.feature_columns,
            "metrics": self.metrics,
            "feature_importances": self.feature_importances,
            "is_trained": self.is_trained
        }
        with open(self.meta_path, 'w', encoding='utf-8') as f:
            json.dump(meta, f, indent=2)
        
        # Save encoders
        joblib.dump(self.encoders, self.model_dir / "encoders.joblib")

    def load_model(self):
        """Loads serialized model if available."""
        if self.model_path.exists() and self.meta_path.exists():
            try:
                self.model = joblib.load(self.model_path)
                with open(self.meta_path, 'r', encoding='utf-8') as f:
                    meta = json.load(f)
                self.task_type = meta.get("task_type", "classification")
                self.target_column = meta.get("target_column")
                self.feature_columns = meta.get("feature_columns", [])
                self.metrics = meta.get("metrics", {})
                self.feature_importances = meta.get("feature_importances", {})
                self.is_trained = meta.get("is_trained", False)

                encoders_path = self.model_dir / "encoders.joblib"
                if encoders_path.exists():
                    self.encoders = joblib.load(encoders_path)

                logger.info(f"Loaded trained model from cache. Target: '{self.target_column}'")
                return True
            except Exception as e:
                logger.error(f"Failed to load cached model: {e}")
                self.is_trained = False
                return False
        return False
