"""主键生成：32 位十六进制字符串，便于前端直接作为字符串 ID 使用。"""

import uuid


def new_id() -> str:
    return uuid.uuid4().hex
