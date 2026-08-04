"""
API Blueprint Routes Definition
"""

from flask import Blueprint
from controllers import api_controller, upload_controller

api_bp = Blueprint('api', __name__, url_prefix='/api')

api_bp.route('/health',    methods=['GET'])(api_controller.get_health)
api_bp.route('/version',   methods=['GET'])(api_controller.get_version)
api_bp.route('/status',    methods=['GET'])(api_controller.get_status)
api_bp.route('/info',      methods=['GET'])(api_controller.get_info)
api_bp.route('/dataset',   methods=['GET'])(api_controller.get_dataset_info)
api_bp.route('/model',     methods=['GET'])(api_controller.get_model_info)
api_bp.route('/predict',   methods=['POST'])(api_controller.handle_prediction)
api_bp.route('/retrain',   methods=['POST'])(api_controller.trigger_retrain)
api_bp.route('/logs',      methods=['GET'])(api_controller.get_logs)
api_bp.route('/upload',    methods=['POST'])(upload_controller.handle_upload)
api_bp.route('/uploads',   methods=['GET'])(upload_controller.list_uploads)
