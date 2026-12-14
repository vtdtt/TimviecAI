"""Chép rules.json và faq.json sang web (public/data/rules.js, public/data/faq.js). Chạy sau mỗi lần sửa luật: python backend/sync_rules.py"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
body = (HERE / "rules.json").read_text(encoding="utf-8").strip()
(HERE.parent / "public" / "data" / "rules.js").write_text(
    f"// File tạo tự động từ backend/rules.json, đừng sửa tay\nwindow.CHAT_RULES = {body};\n", encoding="utf-8")

faq_body = (HERE / "faq.json").read_text(encoding="utf-8").strip()
(HERE.parent / "public" / "data" / "faq.js").write_text(
    f"// File tạo tự động từ backend/faq.json, đừng sửa tay\nwindow.FAQ_DATA = {faq_body};\n", encoding="utf-8")

print("Đã cập nhật public/data/rules.js và public/data/faq.js")
