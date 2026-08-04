"""
API Controller
"""

import sys
import os
import logging
from pathlib import Path
from flask import jsonify, request
from services.model_service import ModelService
from utils.dependency_check import verify_and_install_dependencies

logger = logging.getLogger(__name__)
model_service = ModelService()

def get_health():
    """Health status endpoint."""
    return jsonify({
        "status": "online",
        "service": "AI Model Engine Web App",
        "dataset_status": model_service.loader.loader_status,
        "model_trained": model_service.ml_model.is_trained,
        "is_initializing": model_service.is_initializing,
        "python_version": sys.version
    }), 200

def get_version():
    """Version information endpoint."""
    return jsonify({
        "app_name": "AI Model Engine",
        "version": "2.0.0-production",
        "architecture": "Clean Flask REST Architecture",
        "dataset_source": "KaggleHub (pilkwang/rogii-model-package)",
        "python_target": "3.12"
    }), 200

def get_status():
    """System and pipeline status endpoint."""
    return jsonify({
        "status": "success",
        "system": "online",
        "is_initializing": model_service.is_initializing,
        "pipeline": model_service.get_status()
    }), 200

def get_info():
    """General API info endpoint."""
    return jsonify({
        "app": "AI Model Engine Web Application",
        "status": "running",
        "endpoints": [
            "/", "/health", "/version", "/status",
            "/api/info", "/api/model", "/api/dataset",
            "/api/predict", "/api/retrain", "/api/logs"
        ]
    }), 200

def get_dataset_info():
    """Returns detailed dataset metadata and schema info."""
    meta = model_service.loader.get_metadata()
    df = model_service.loader.get_data()

    sample_records = []
    if df is not None and not df.empty:
        # Return first 5 rows sample safely
        sample_records = df.head(5).to_dict(orient='records')

    return jsonify({
        "status": "success",
        "metadata": meta,
        "sample": sample_records
    }), 200

def get_model_info():
    """Returns trained model stats, task type, feature list, and metrics."""
    status_info = model_service.get_status()
    return jsonify({
        "status": "success",
        "model": status_info["model"],
        "charts": status_info["charts"]
    }), 200

def handle_prediction():
    """Processes prediction request."""
    data = request.get_json() or {}
    logger.info(f"Incoming prediction payload: {data}")

    try:
        result = model_service.predict(data)
        return jsonify({
            "status": "success",
            "result": result
        }), 200
    except Exception as e:
        logger.error(f"Prediction execution failed: {e}")
        return jsonify({
            "status": "error",
            "error_name": e.__class__.__name__,
            "message": str(e),
            "cause": "Invalid feature payload or uninitialized model.",
            "suggested_fix": "Verify feature names and numeric types."
        }), 400

def trigger_retrain():
    """Triggers asynchronous model retraining."""
    try:
        model_service.initialize_pipeline_async(force_retrain=True)
        return jsonify({
            "status": "success",
            "message": "Model retraining triggered in background thread."
        }), 200
    except Exception as e:
        logger.error(f"Retrain trigger failed: {e}")
        return jsonify({
            "status": "error",
            "error_name": e.__class__.__name__,
            "message": str(e)
        }), 500

def get_logs():
    """Returns recent log lines from logs/app.log."""
    log_file = Path("logs/app.log")
    lines = []
    if log_file.exists():
        try:
            with open(log_file, "r", encoding="utf-8", errors="replace") as f:
                lines = f.readlines()[-150:]
        except Exception as e:
            lines = [f"Error reading log file: {str(e)}"]
    else:
        lines = ["Log file initialized."]

    return jsonify({
        "status": "success",
        "lines": [line.strip() for line in lines]
    }), 200
