"""
Production-Ready Flask AI Web Application
Main Entry Point
"""

import os
import sys
import time
import logging
from flask import Flask, request, g

from config import config_by_name
from utils.logger import setup_logger
from utils.dependency_check import verify_and_install_dependencies
from utils.error_handler import register_error_handlers
from routes.main import main_bp
from routes.api import api_bp
from services.model_service import ModelService

def create_app(config_name=None):
    """
    Flask Application Factory
    """
    if config_name is None:
        config_name = os.environ.get('FLASK_ENV', 'development')

    app = Flask(__name__, static_folder='static', template_folder='templates')
    
    # Load configuration
    config_cls = config_by_name.get(config_name, config_by_name['default'])
    app.config.from_object(config_cls)

    # Setup Logging (Prevent duplicate handlers under Werkzeug reloader)
    is_main_process = os.environ.get('WERKZEUG_RUN_MAIN') == 'true' or not app.config.get('DEBUG', False)
    setup_logger(app, log_file=app.config['LOG_FILE'])
    logger = logging.getLogger("app")

    if is_main_process:
        logger.info(f"Starting Flask AI Web Application in '{config_name}' mode...")

    # Dependency check on startup
    dep_status = verify_and_install_dependencies()

    # Register Error Middleware Handlers
    register_error_handlers(app)

    # Register Blueprints
    app.register_blueprint(main_bp)
    app.register_blueprint(api_bp)

    # --- Request Performance & Response Logging Middleware ---
    @app.before_request
    def start_timer():
        g.start_time = time.time()

    @app.after_request
    def log_request(response):
        if hasattr(g, 'start_time'):
            elapsed_ms = (time.time() - g.start_time) * 1000
            logger.info(f"{request.method} {request.path} - {response.status_code} ({elapsed_ms:.2f} ms)")
        return response

    # --- Non-Blocking Background Pipeline Initialization ---
    if is_main_process:
        try:
            logger.info("Triggering non-blocking background dataset discovery & ML model initialization...")
            model_service = ModelService()
            model_service.initialize_pipeline_async()
        except Exception as e:
            logger.error(f"Error triggering background initialization: {e}")

    return app

app = create_app()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    host = os.environ.get('HOST', '0.0.0.0')
    app.run(host=host, port=port, debug=app.config.get('DEBUG', False))
