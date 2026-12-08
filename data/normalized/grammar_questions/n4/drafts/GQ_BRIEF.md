# Brief: soạn câu ngữ pháp JLPT N4 (文の文法1 + 文の文法2 ★)

Learning Hub là app luyện thi JLPT cho người Việt. Bạn soạn câu luyện tập ngữ pháp N4 theo đúng dạng đề JLPT, cho các điểm ngữ pháp được giao. Câu do AI soạn, sau đó 2 AI khác giải mù: câu nào có 2 đáp án hợp lý hoặc mơ hồ sẽ bị loại, nên **mỗi câu phải có duy nhất 1 đáp án đúng, rõ ràng**.

## Thư mục làm việc
`D:\Japanese\data\normalized\grammar_questions\n4\drafts\`
- `points_<lô>.json`: các điểm ngữ pháp được giao (id, mẫu, nghĩa, cách nối, hạn chế, mẫu dễ nhầm, ví dụ).
- `allowed_kanji.txt`: **chỉ** được dùng kanji trong file này (N5 ∪ N4). Chữ khác viết hiragana.
- Mẫu định dạng (N5): `D:\Japanese\data\normalized\grammar_questions\grammar_questions.json` (xem vài mục đầu).
- Công cụ kiểm: `D:\Japanese\backend\.venv\Scripts\python -X utf8 D:\Japanese\data\normalized\grammar_questions\n4\drafts\check_gq.py <file lô>` (luật của importer: số ô trống, ★, 4 lựa chọn khác nhau, kanji ngoài tập, trùng câu).

## Mỗi điểm ngữ pháp: 3 câu
- `_1`, `_2`: `grammar_form` (文の文法1) — câu có đúng 1 chỗ trống `（　　）`, 4 lựa chọn. Hai câu kiểm hai khía cạnh khác nhau (ví dụ: dạng chia đúng trước mẫu; phân biệt với mẫu dễ nhầm trong `similar_patterns`; chọn đúng mẫu theo ngữ cảnh).
- `_3`: `sentence_composition` (文の文法2 ★) — câu có đúng 3 ô `＿＿` và 1 ô `★` (viết `＿＿ ＿＿ ★ ＿＿` theo vị trí, cách nhau dấu cách), 4 mảnh ghép; **chỉ 1 thứ tự ghép hợp lệ và tự nhiên**. `star_position` = vị trí ô ★ (1–4), `expected_sequence` = số thứ tự lựa chọn đặt vào ô 1..4, `answer` = `expected_sequence[star_position-1]`. Đa dạng vị trí ★ (đừng luôn để ô 3).

```json
{"question_id": "Q_N4_GQ_001_1", "grammar_id": "GRA_N4_001", "mondai_type": "grammar_form",
 "question_text": "A「どうしたんですか。」B「頭が（　　）んです。」", "options": ["いたい", "いたく", "いたくて", "いたいだ"],
 "answer": 1, "star_position": null, "expected_sequence": null,
 "explanation_vi": "Câu đúng: 「頭が いたいんです。」 – Tôi bị đau đầu. Tính từ い thể thông thường + んです.",
 "option_explanations": {"1": "Đúng. …", "2": "Sai. …", "3": "Sai. …", "4": "Sai. …"},
 "audited": true, "excluded": false, "review_log": []}
```
- `question_id`: `Q_N4_GQ_<3 số cuối của grammar_id>_<1|2|3>`.
- Câu viết như đề JLPT: có khoảng trắng giữa các cụm (分かち書き) như mẫu N5 hoặc viết liền tự nhiên đều được, nhưng nhất quán trong lô. Hội thoại dùng `A「…」B「…」`.
- `explanation_vi`: câu đúng hoàn chỉnh + nghĩa tiếng Việt + vì sao. `option_explanations`: lý do đúng/sai cho cả 4 lựa chọn (★: ghi mảnh đó nằm ở ô nào).
- Đặt đáp án đúng rải đều 1–4.

## Yêu cầu chất lượng (quan trọng nhất)
- Phương án nhiễu phải **sai chắc chắn** về ngữ pháp hoặc rõ ràng sai nghĩa trong ngữ cảnh — không để phương án nhiễu "cũng được". Tránh cặp gần nghĩa có thể thay nhau (ví dụ から/ので trong nhiều ngữ cảnh, ～たら/～ば khi cả hai tự nhiên). Nếu dùng cặp dễ nhầm thì ngữ cảnh phải loại trừ rõ một bên (ví dụ thời/thể, chủ ngữ ngôi thứ 3, lời mời/yêu cầu sau ので/から).
- Câu ★: thử mọi hoán vị hợp lý trong đầu; nếu có 2 thứ tự đều đúng thì sửa mảnh ghép. Phần câu cố định (trước/sau các ô) phải đủ để khoá thứ tự.
- Từ vựng trình độ N5–N4; ngữ cảnh đời sống tự nhiên. Không chép câu từ đề JLPT thật hay sách/web; không lặp lại nguyên câu ví dụ trong `points_*.json`.
- Mọi kanji phải nằm trong `allowed_kanji.txt`.

## Quy trình
1. Đọc `points_<lô>.json` được giao, soạn đủ 3 câu cho mỗi điểm.
2. Ghi ra `gq_batch_<lô>.json` (danh sách JSON, UTF-8, `ensure_ascii=False`, indent 1) trong thư mục làm việc.
3. Chạy công cụ kiểm; sửa đến khi `problems: 0`.
4. Tự rà lại từng câu như một thí sinh: che đáp án, giải lại; câu nào bạn thấy có thể có 2 đáp án thì sửa.
5. Báo cáo ngắn: số câu, các điểm khó soạn và cách bạn khoá đáp án.
