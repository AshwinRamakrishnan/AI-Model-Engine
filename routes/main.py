"""
Main Routes Blueprint for HTML Web Pages & Root Endpoints
"""

from flask import Blueprint, render_template
from controllers import api_controller

main_bp = Blueprint('main', __name__)

@main_bp.route('/')
def index():
    """Renders main HTML dashboard interface immediately."""
    return render_template('index.html')

@main_bp.route('/health')
def root_health():
    """Alias for /api/health."""
    return api_controller.get_health()

@main_bp.route('/version')
def root_version():
    """Alias for /api/version."""
    return api_controller.get_version()

@main_bp.route('/status')
def root_status():
    """Alias for /api/status."""
    return api_controller.get_status()
