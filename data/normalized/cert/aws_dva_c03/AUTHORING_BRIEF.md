# Brief soạn nội dung AWS DVA-C03 (ADR-038)

Người học: lập trình viên người Việt (Java/Spring Boot), thi **AWS Certified Developer – Associate DVA-C03** cuối 05/2027.
Đề thi bằng tiếng Anh. Mỗi nội dung có **bản gốc tiếng Anh** (`en`) để quen thuật ngữ đề thi và **bản dịch tiếng Việt** (`vi`) để hiểu chắc.

Khung: `exam_guide.json` (nguyên văn exam guide chính thức, đọc 07/12/2026): 4 domain, 12 task, 72 skill.

## Nguồn được phép
- Chỉ tài liệu chính thức của AWS: `https://docs.aws.amazon.com/...`, `https://aws.amazon.com/<service>/faqs/`, whitepaper trên `aws.amazon.com`, `https://repost.aws/knowledge-center/...`.
- **Mở trang (WebFetch) và đọc trước khi trích dẫn.** Mỗi URL trong `references`/`quote` phải là trang đã mở được và có nội dung đó. Không bịa URL.
- **Không** chép câu hỏi hay nội dung từ Udemy, bộ đề thương mại, exam dump, trang luyện đề bên thứ ba (Tutorials Dojo, ExamTopics, Whizlabs…). Câu hỏi phải tự soạn.
- Dịch vụ mới (Amazon Bedrock AgentCore, Kiro, Amazon Quick, Amazon Q Developer…): chỉ viết điều đã đọc thấy trên docs chính thức hiện tại. Không suy đoán tính năng.

## Văn phong
- `en`: ghi chú học tập bằng tiếng Anh rõ ràng, đúng thuật ngữ AWS (tên API, tham số, tên trên console, ví dụ `ReservedConcurrentExecutions`, `VisibilityTimeout`, `ConsistentRead`). Viết bằng lời của mình, bám sát docs.
- `quote` (tuỳ chọn, khuyến khích cho điểm then chốt): 1–2 câu **nguyên văn** từ trang docs, kèm `url` của trang đó. Đây là "nội dung nguyên mẫu" để người học đối chiếu.
- `vi`: dịch đúng nghĩa, tự nhiên. Giữ thuật ngữ kỹ thuật tiếng Anh (Lambda function, partition key, visibility timeout…), lần đầu có thể giải thích trong ngoặc.
- Số liệu dễ đổi (quota, giới hạn, giá trị mặc định, giá) đặt `"volatile": true` và phải có trong trang tham chiếu.

## File và định dạng (UTF-8, JSON hợp lệ, thụt 1 hoặc 2 dấu cách)
Thư mục: `data/normalized/cert/<track>/` (ví dụ `aws_dva_c03/`, sau này `aws_saa_c03/`). Ký hiệu `<d>_<t>` = task, ví dụ task 1.2 → `1_2`.
Quy chuẩn ID: `AWS_DVA_C03` giữ tương thích `AWS_L/C/Q_<d>_<t>_<nn(n)>` (hoặc `DVA_C03_...`); mọi chứng chỉ mới (như `AWS_SAA_C03`) **bắt buộc** dùng prefix mã kỳ thi (`SAA_C03_L_1_1_01`, `SAA_C03_C_1_1_001`, `SAA_C03_Q_1_1_001`) để không bao giờ trùng khóa chính SQLite.

### `topics/<d>_<t>.json` — bài học
```json
{
  "task_id": "1.2",
  "lessons": [
    {
      "id": "AWS_L_1_2_01",
      "skill_ids": ["1.2.2"],
      "title": {"en": "Configuring Lambda functions", "vi": "Cấu hình hàm Lambda"},
      "points": [
        {
          "en": "Timeout is the maximum time a single invocation can run. The default is 3 seconds and the maximum is 1,800 seconds (30 minutes) for on-demand event functions (3–900 seconds for Lambda Web Functions).",
          "vi": "Timeout là thời gian tối đa một lần gọi được chạy. Mặc định 3 giây, tối đa 1.800 giây (30 phút) cho hàm sự kiện on-demand (3–900 giây cho Lambda Web Functions).",
          "quote": {"text": "<1–2 câu nguyên văn từ trang>", "url": "https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html"},
          "references": [{"title": "Configure Lambda function timeout", "url": "https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html"}],
          "volatile": true
        }
      ],
      "exam_tips": [{"en": "If a function times out while processing SQS messages, ...", "vi": "Nếu hàm bị timeout khi xử lý message SQS, ..."}],
      "glossary": [{"term": "reserved concurrency", "vi": "concurrency dành riêng: số instance tối đa dành cho 1 hàm"}],
      "audited": true,
      "review_log": [{"date": "2026-12-07", "by": "author", "note": "soạn từ docs Lambda"}]
    }
  ]
}
```
- Mọi skill của task phải có ≥1 bài học (`skill_ids`). Mỗi bài 4–10 `points`, đủ để trả lời câu hỏi thi về skill đó (khái niệm, khi nào dùng, cấu hình/API quan trọng, giới hạn hay bị hỏi, so sánh với lựa chọn dễ nhầm).
- `exam_tips`: mẹo phân biệt đáp án hay gặp trong đề (từ khoá "LEAST operational overhead", "MOST cost-effective"…).

### `flashcards/<d>_<t>.json` — thẻ SRS
```json
[
  {"id": "AWS_C_1_2_001", "task_id": "1.2", "skill_id": "1.2.2",
   "front": {"en": "What is the maximum timeout of a Lambda function?", "vi": "Timeout tối đa của hàm Lambda là bao nhiêu?"},
   "back": {"en": "900 seconds (15 minutes). Default: 3 seconds.", "vi": "900 giây (15 phút). Mặc định: 3 giây."},
   "references": [{"title": "Configure Lambda function timeout", "url": "https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html"}],
   "audited": true}
]
```
- 2–3 thẻ mỗi skill; mỗi thẻ 1 ý (định nghĩa, so sánh, giới hạn, API/tham số, "khi nào dùng X").

### `questions/<d>_<t>.json` — câu tình huống kiểu đề thi
```json
[
  {
    "id": "AWS_Q_1_2_001", "task_id": "1.2", "skill_ids": ["1.2.3"], "difficulty": 2,
    "question": {"en": "A developer has a Lambda function that is invoked asynchronously by Amazon S3 ... Which solution will meet these requirements with the LEAST development effort?",
                 "vi": "Một lập trình viên có hàm Lambda được Amazon S3 gọi bất đồng bộ ... Giải pháp nào đáp ứng yêu cầu với CÔNG SỨC PHÁT TRIỂN ÍT NHẤT?"},
    "select_count": 1,
    "options": [
      {"id": "A", "en": "...", "vi": "..."}, {"id": "B", "en": "...", "vi": "..."},
      {"id": "C", "en": "...", "vi": "..."}, {"id": "D", "en": "...", "vi": "..."}
    ],
    "answer": ["C"],
    "option_explanations": {
      "A": {"en": "Incorrect. ...", "vi": "Sai. ..."}, "B": {"en": "Incorrect. ...", "vi": "Sai. ..."},
      "C": {"en": "Correct. ...", "vi": "Đúng. ..."}, "D": {"en": "Incorrect. ...", "vi": "Sai. ..."}
    },
    "explanation": {"en": "Key idea in 1–3 sentences.", "vi": "Ý chính trong 1–3 câu."},
    "references": [{"title": "...", "url": "https://docs.aws.amazon.com/..."}],
    "audited": true,
    "review_log": [{"date": "2026-12-07", "by": "author", "note": "soạn mới"}]
  }
]
```
- Kiểu đề thật: tình huống 2–5 câu, yêu cầu rõ ("LEAST operational overhead", "MOST secure", "MOST cost-effective", "with the FEWEST code changes"…).
- Chọn 1: đúng 4 lựa chọn. Chọn nhiều: `select_count` 2 (≥5 lựa chọn) hoặc 3 (6 lựa chọn), câu tiếng Anh kết thúc bằng `(Choose TWO.)` / `(Choose THREE.)`; bản `vi` ghi `(Chọn HAI.)` / `(Chọn BA.)`. Khoảng 25% câu là chọn nhiều.
- **Chỉ một bộ đáp án đúng, chứng minh được bằng docs.** Phương án nhiễu hợp lý (dịch vụ/tính năng có thật, dùng sai chỗ), nhưng sai rõ ràng theo docs. Không dùng "All/None of the above". Không đánh đố bằng con số dễ đổi.
- Rải đều vị trí đáp án đúng (A/B/C/D không lệch).
- `option_explanations`: mọi lựa chọn, nói vì sao đúng/sai theo docs.
- Độ khó `difficulty`: 1 dễ, 2 trung bình (đa số), 3 khó.

## Tự kiểm trước khi bàn giao
```bash
cd D:/LearningHub/backend && PYTHONIOENCODING=utf-8 .venv/Scripts/python -m hub cert-check <task_id> [<task_id>...]
```
Phải ra `errors: 0` và không còn dòng `coverage` cho task của mình. Chỉ ghi file của task được giao; không sửa file khác.
