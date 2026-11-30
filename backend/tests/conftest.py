import os
import tempfile

import pytest

# Eigene Datenbank für Tests, bevor irgendetwas aus core/ importiert wird
_tmp = tempfile.mkdtemp(prefix="dashboard-test-")
os.environ["DASHBOARD_DATA_DIR"] = _tmp
os.environ["DASHBOARD_FRONTEND_DIST"] = os.path.join(_tmp, "no-frontend")


@pytest.fixture()
def client():
    from fastapi.testclient import TestClient

    from main import app

    with TestClient(app) as c:
        yield c
