import logging
import sys
from pathlib import Path
from logging.handlers import TimedRotatingFileHandler


LOG_DIR = Path("logs")
LOG_FILE = LOG_DIR / "app.log"


def setup_logging():

    #on cree le fichier s'il n'existe pas
    LOG_DIR.mkdir(parents=True, exist_ok=True)

    #on formate 
    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
    )

    # console logs
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(formatter)

    # file logs avec rotation
    file_handler = TimedRotatingFileHandler(
        LOG_FILE,
         when="midnight",   # rotation chaque jour
        backupCount=30,    # garder 30 jours de logs
    )

    file_handler.setFormatter(formatter)

    logging.basicConfig(
        level=logging.INFO,
        handlers=[console_handler, file_handler],
    )

    # Attraper les exceptions non gérés par l'appli
    def handle_exception(exc_type, exc_value, exc_traceback):
        if issubclass(exc_type, KeyboardInterrupt):
            sys.__excepthook__(exc_type, exc_value, exc_traceback)
            return
        logger = get_logger("fatal")
        logger.error("Uncaught exception", exc_info=(exc_type, exc_value, exc_traceback))

    sys.excepthook = handle_exception


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)