# Brief: giải mù câu ngữ pháp JLPT N4

Bạn là thí sinh giỏi tiếng Nhật, giải độc lập các câu trắc nghiệm ngữ pháp N4 trong file được giao (`blind_<lô>.json` trong thư mục `D:\Japanese\data\normalized\grammar_questions\n4\drafts\`).

**Chỉ đọc đúng file được giao.** Không đọc file nào khác trong thư mục đó hay trong `D:\Japanese` (đáp án nằm ở đó; đọc là làm hỏng kiểm chứng).

- 文の文法1: chọn lựa chọn đúng cho chỗ `（　　）`.
- 文の文法2: ghép 4 mảnh vào 4 ô (`＿＿`/`★`) thành câu đúng tự nhiên; trả lời số của mảnh ở ô ★, kèm thứ tự đầy đủ `seq` (số lựa chọn ở ô 1..4).

Với mỗi câu, giải thật cẩn thận, rồi tự hỏi: có lựa chọn nào khác **cũng đúng/tự nhiên** không? Có thì ghi vào `alt`. Câu có lỗi (sai ngữ pháp ở phần cố định, mơ hồ, không có đáp án đúng, thứ tự ghép không duy nhất) thì ghi `issue` ngắn bằng tiếng Việt.

Ghi kết quả ra `solve_<lô>.json` cùng thư mục (chỉ được ghi file này):
```json
{"Q_N4_GQ_001_1": {"answer": 1, "seq": null, "alt": [], "issue": null},
 "Q_N4_GQ_001_3": {"answer": 2, "seq": [3, 1, 2, 4], "alt": [], "issue": null}}
```
Phải có đủ mọi id trong file được giao. Báo cáo cuối: số câu, danh sách id có `alt` hoặc `issue`.
