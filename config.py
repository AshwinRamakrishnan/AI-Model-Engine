"""
Application Configuration Module
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

BASE_DIR = Path(__file__).resolve().parent

class Config:
    """Base Configuration"""
    SECRET_KEY = os.environ.get('SECRET_KEY', 'default-dev-secret-key-12345')
    LOG_LEVEL = os.environ.get('LOG_LEVEL', 'INFO')
    LOG_FILE = BASE_DIR / 'logs' / 'app.log'
    
    # KaggleHub Settings
    KAGGLE_DATASET_HANDLE = os.environ.get('KAGGLEHUB_DATASET_HANDLE', 'pilkwang/rogii-model-package')
    CACHE_DIR = BASE_DIR / 'data_cache'
    MODEL_DIR = BASE_DIR / 'models_cache'
    STATIC_CHARTS_DIR = BASE_DIR / 'static' / 'images'
    
    # Supported dataset extensions
    SUPPORTED_EXTENSIONS = ['.csv', '.parquet', '.xlsx', '.xls', '.json']
    
    # Model defaults
    MODEL_FILE = MODEL_DIR / 'trained_model.joblib'
    METADATA_FILE = MODEL_DIR / 'model_metadata.json'

    # Upload settings
    MAX_CONTENT_LENGTH = 500 * 1024 * 1024   # 500 MB
    UPLOAD_FOLDER = BASE_DIR / 'uploads'

class DevelopmentConfig(Config):
    """Development Configuration"""
    DEBUG = True

class ProductionConfig(Config):
    """Production Configuration"""
    DEBUG = False

config_by_name = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'default': DevelopmentConfig
}
