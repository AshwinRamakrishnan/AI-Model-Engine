"""
Dataset Upload & Management Controller
Handles file uploads (CSV, Parquet, Excel, JSON) and dataset switching.
"""

import os
import logging
import threading
from pathlib import Path
from flask import jsonify, request, current_app
import pandas as pd

logger = logging.getLogger(__name__)

UPLOAD_FOLDER = Path("uploads")
UPLOAD_FOLDER.mkdir(parents=True, exist_ok=True)
SUPPORTED_EXTENSIONS = {'.csv', '.parquet', '.xlsx', '.xls', '.json'}
MAX_UPLOAD_BYTES = 500 * 1024 * 1024  # 500 MB


def allowed_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in SUPPORTED_EXTENSIONS


def handle_upload():
    """Handles multipart file upload, validates format, then re-initialises the ML pipeline."""
    from services.model_service import ModelService
    from dataset_loader import DatasetLoader

    if 'file' not in request.files:
        return jsonify({"status": "error", "message": "No file part in request."}), 400

    file = request.files['file']
    if not file or file.filename == '':
        return jsonify({"status": "error", "message": "No file selected."}), 400

    if not allowed_file(file.filename):
        return jsonify({
            "status": "error",
            "message": f"Unsupported file type. Allowed: {', '.join(SUPPORTED_EXTENSIONS)}"
        }), 400

    # Secure save
    original_name = Path(file.filename).name
    save_path = UPLOAD_FOLDER / original_name
    file.save(str(save_path))

    # Validate readable
    ext = save_path.suffix.lower()
    try:
        if ext == '.csv':
            df_test = pd.read_csv(save_path, nrows=5)
        elif ext == '.parquet':
            df_test = pd.read_parquet(save_path)
            df_test = df_test.head(5)
        elif ext in ('.xlsx', '.xls'):
            df_test = pd.read_excel(save_path, nrows=5)
        elif ext == '.json':
            try:
                df_test = pd.read_json(save_path, nrows=5)
            except Exception:
                df_test = pd.read_json(save_path, lines=True, nrows=5)
        else:
            return jsonify({"status": "error", "message": "Unsupported format."}), 400

        if df_test.empty:
            return jsonify({"status": "error", "message": "File appears empty or unreadable."}), 400
    except Exception as e:
        save_path.unlink(missing_ok=True)
        return jsonify({"status": "error", "message": f"Cannot parse file: {str(e)}"}), 400

    # Swap DatasetLoader singleton to point at uploaded file
    loader = DatasetLoader()
    loader._df = None
    loader.metadata = {}
    loader.loader_status = "Uninitialized"
    loader.loaded_file_path = None
    loader._uploaded_file = save_path   # custom attribute picked up below

    # Monkey-patch load_dataset to use the uploaded file directly
    def _load_uploaded():
        with loader._lock:
            if loader._df is not None:
                return loader._df, loader.metadata

            loader.loader_status = "Loading"
            df = loader._try_read_file(save_path, ext)
            if df is None or df.empty:
                loader.loader_status = "Failed"
                loader.metadata = {"status": "Error", "dataset_name": "Unavailable"}
                return None, loader.metadata

            loader._df = df
            loader.loaded_file_path = save_path
            loader.loader_status = "Loaded"

            mem_bytes = df.memory_usage(deep=True).sum()
            mem_str = f"{mem_bytes/(1024*1024):.2f} MB" if mem_bytes >= 1024*1024 else f"{mem_bytes/1024:.2f} KB"
            from datetime import datetime
            stat_info = save_path.stat()
            last_mod = datetime.fromtimestamp(stat_info.st_mtime).strftime('%Y-%m-%d %H:%M:%S')

            loader.metadata = {
                "status": "Loaded",
                "dataset_name": original_name,
                "file_path": str(save_path),
                "file_type": ext.upper().lstrip('.') + " File",
                "rows": int(df.shape[0]),
                "columns": int(df.shape[1]),
                "column_names": list(df.columns),
                "dtypes": {col: str(dtype) for col, dtype in df.dtypes.items()},
                "memory_usage": mem_str,
                "memory_bytes": int(mem_bytes),
                "missing_values": int(df.isnull().sum().sum()),
                "last_modified": last_mod,
                "handle": "uploaded"
            }
            return loader._df, loader.metadata

    import types
    loader.load_dataset = types.MethodType(lambda self, force_reload=False: _load_uploaded(), loader)
    loader.get_data = types.MethodType(lambda self: self._df if self._df is not None else _load_uploaded()[0], loader)
    loader.get_metadata = types.MethodType(lambda self: self.metadata if self.metadata else _load_uploaded()[1], loader)

    # Reset the ML model so we retrain on new data
    model_service = ModelService()
    model_service.ml_model.is_trained = False
    model_service.charts = {}

    # Trigger async retrain
    model_service.initialize_pipeline_async(force_retrain=True)

    logger.info(f"Uploaded dataset '{original_name}' accepted — retraining pipeline...")

    return jsonify({
        "status": "success",
        "message": f"Dataset '{original_name}' uploaded successfully. ML pipeline retraining in background.",
        "filename": original_name,
        "rows": int(df_test.shape[0]),
        "preview_columns": list(df_test.columns)
    }), 200


def list_uploads():
    """Returns list of previously uploaded datasets."""
    files = []
    for p in UPLOAD_FOLDER.glob("*"):
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS:
            stat = p.stat()
            files.append({
                "filename": p.name,
                "size_kb": round(stat.st_size / 1024, 2),
                "modified": str(pd.Timestamp(stat.st_mtime, unit='s').strftime('%Y-%m-%d %H:%M'))
            })
    return jsonify({"status": "success", "files": sorted(files, key=lambda x: x["modified"], reverse=True)}), 200
