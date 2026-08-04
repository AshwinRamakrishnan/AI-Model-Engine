"""
Dependency Verification Utility
"""

import sys
import subprocess
import importlib
import logging

logger = logging.getLogger(__name__)

REQUIRED_PACKAGES = {
    'flask': 'Flask',
    'pandas': 'Pandas',
    'numpy': 'NumPy',
    'sklearn': 'Scikit-Learn (scikit-learn)',
    'kagglehub': 'KaggleHub',
    'joblib': 'Joblib',
    'matplotlib': 'Matplotlib',
    'seaborn': 'Seaborn',
    'requests': 'Requests',
    'dotenv': 'python-dotenv'
}

PACKAGE_INSTALL_NAMES = {
    'sklearn': 'scikit-learn',
    'dotenv': 'python-dotenv'
}

def verify_and_install_dependencies():
    """
    Checks if all required Python dependencies are installed.
    Installs missing packages dynamically if necessary.
    """
    missing = []
    status = {}

    for module_name, display_name in REQUIRED_PACKAGES.items():
        try:
            importlib.import_module(module_name)
            status[display_name] = "Installed"
        except ImportError:
            status[display_name] = "Missing"
            missing.append(module_name)

    if missing:
        logger.warning(f"Missing dependencies detected: {missing}. Attempting auto-installation...")
        for mod in missing:
            install_name = PACKAGE_INSTALL_NAMES.get(mod, mod)
            try:
                logger.info(f"Installing missing package: {install_name}...")
                subprocess.check_call([sys.executable, "-m", "pip", "install", install_name])
                status[REQUIRED_PACKAGES[mod]] = "Installed (Auto-recovered)"
            except Exception as e:
                logger.error(f"Failed to install package '{install_name}': {str(e)}")
                status[REQUIRED_PACKAGES[mod]] = f"Failed to install: {str(e)}"
    else:
        logger.info("All required dependencies are verified and available.")

    return status
