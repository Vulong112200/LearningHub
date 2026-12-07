"""pytest plugin, chỉ dùng trên máy thiếu `data/raw/` + bản chép đề (bị gitignore): thay bước import đầy đủ
(`pipeline.run_all`, cần dữ liệu gốc) bằng một bản sao DB của người học, để các test API/dữ liệu chạy được.

Dùng để kiểm hồi quy: chạy cùng bộ test trên code trước và sau khi sửa, rồi so tập PASSED/FAILED. Một số test vẫn
fail vì thiếu file audio/ảnh/đề gốc; chỉ có *chênh lệch* giữa hai lần chạy mới có ý nghĩa.

    cp data/database/hub.sqlite <thư mục tạm>/realdb.sqlite        # KHÔNG trỏ thẳng vào DB thật
    cd backend
    REALDB_COPY=<thư mục tạm>/realdb.sqlite PYTHONPATH=scripts PYTHONHASHSEED=0 \
      .venv/Scripts/python -m pytest tests -q -p pytest_realdb -rA | grep -E "^(PASSED|FAILED|ERROR)"

PYTHONHASHSEED=0: `test_generated_ids_are_stable` phụ thuộc hash seed (Known issues trong docs/PROGRESS.md).
"""
import os
import sqlite3


def pytest_configure(config):
    from hub import db
    from hub.ingestion import pipeline

    def run_all_from_copy(conn, check_network=False):
        src = sqlite3.connect(os.environ["REALDB_COPY"])
        src.backup(conn)
        src.close()
        db.migrate(conn)
        return {}
    pipeline.run_all = run_all_from_copy
