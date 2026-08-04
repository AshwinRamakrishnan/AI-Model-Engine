"""
Unified ML Model & Analytics Service
"""

import logging
import threading
from dataset_loader import DatasetLoader
from models.ml_model import DynamicMLModel
from services.chart_service import ChartService

logger = logging.getLogger(__name__)

class ModelService:
    """Service handling dataset initialization, model training, predictions, and visualization generation."""

    _instance = None
    _lock = threading.Lock()

    def __new__(cls, *args, **kwargs):
        with cls._lock:
            if cls._instance is None:
                cls._instance = super(ModelService, cls).__new__(cls)
                cls._instance._initialized = False
            return cls._instance

    def __init__(self):
        if self._initialized:
            return
        self._initialized = True
        self.loader = DatasetLoader()
        self.ml_model = DynamicMLModel()
        self.chart_service = ChartService()
        self.charts = {}
        self.is_initializing = False

    def initialize_pipeline_async(self, force_retrain=False):
        """Triggers pipeline initialization in a background non-blocking thread."""
        if self.is_initializing:
            logger.info("Pipeline initialization is already in progress.")
            return

        self.is_initializing = True   # mark early so status poll sees it immediately
        thread = threading.Thread(
            target=self._run_pipeline_initialization,
            args=(force_retrain,),
            daemon=True,
            name="MLPipelineInitializer"
        )
        thread.start()
        logger.info("Background thread launched for non-blocking ML pipeline initialization.")

    def _run_pipeline_initialization(self, force_retrain=False):
        """Internal synchronous pipeline execution."""
        with self._lock:
            self.is_initializing = True
            try:
                logger.info("Executing Model Service Pipeline...")
                df, meta = self.loader.load_dataset()

                if df is None or df.empty:
                    logger.warning("Pipeline initialization paused: No valid dataset found.")
                    return

                # Check if model is cached or requires retraining
                if not self.ml_model.is_trained or force_retrain:
                    try:
                        logger.info("Training dynamic ML model on dataset...")
                        self.ml_model.preprocess_and_fit(df)
                    except Exception as e:
                        logger.error(f"Failed to train dynamic ML model: {e}")

                # Generate Visualization Charts
                heatmap_url = self.chart_service.generate_correlation_heatmap(df)
                dist_url = self.chart_service.generate_target_distribution(df, self.ml_model.target_column)
                fi_url = self.chart_service.generate_feature_importance_chart(self.ml_model.feature_importances)

                self.charts = {
                    "correlation_heatmap": heatmap_url,
                    "target_distribution": dist_url,
                    "feature_importance": fi_url
                }

                logger.info("Model Service Pipeline initialization completed successfully.")
            finally:
                self.is_initializing = False

    def initialize_pipeline(self, force_retrain=False):
        """Synchronous wrapper for explicit retrain actions."""
        self._run_pipeline_initialization(force_retrain=force_retrain)
        return self.get_status()

    def predict(self, input_features):
        """Passes input features to ML model for prediction."""
        if not self.ml_model.is_trained:
            self.ml_model.load_model()
            if not self.ml_model.is_trained:
                raise ValueError("ML model is initializing or not trained yet.")
        
        return self.ml_model.predict(input_features)

    def get_status(self):
        """Gets full status of dataset, model, and system instantly."""
        meta = self.loader.metadata or {
            "status": "Initializing",
            "dataset_name": "Loading...",
            "rows": 0,
            "columns": 0
        }
        
        return {
            "dataset": meta,
            "is_initializing": self.is_initializing,
            "model": {
                "is_trained":     self.ml_model.is_trained,
                "target_column":  self.ml_model.target_column,
                "task_type":      self.ml_model.task_type,
                "feature_count":  len(self.ml_model.feature_columns),
                "features":       self.ml_model.feature_columns,    # alias used by frontend
                "feature_columns": self.ml_model.feature_columns,
                "metrics":        self.ml_model.metrics,
                "feature_importances": self.ml_model.feature_importances
            },
            "charts": self.charts
        }
