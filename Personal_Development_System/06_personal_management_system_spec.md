# Đặc tả hệ thống phần mềm quản lý mục tiêu cá nhân

## 1. Mục tiêu sản phẩm

Xây dựng một ứng dụng cá nhân giúp quản lý mục tiêu dài hạn và chuyển
chúng thành kế hoạch có thể thực hiện, theo dõi và đánh giá.

Ứng dụng không chỉ là todo list. Nó cần liên kết: - Tầm nhìn dài hạn. -
Mục tiêu năm/quý/tháng. - Kỹ năng và lộ trình học. - Chứng chỉ và kỳ
thi. - Dự án/portfolio. - Ngân sách và tài chính. - Nhật ký hoạt động. -
KPI và đánh giá định kỳ.

## 2. Người dùng và phạm vi

-   Người dùng ban đầu: một cá nhân.
-   Có thể thiết kế mở rộng nhiều người dùng sau này.
-   Ưu tiên desktop/web responsive.
-   Có thể xây backend API và frontend web/mobile.
-   Dữ liệu phải xuất được JSON/CSV/Markdown để tránh phụ thuộc nền
    tảng.

## 3. Các module chính

### 3.1 Profile

-   Thông tin nền tảng.
-   Kinh nghiệm và kỹ năng.
-   Ngoại ngữ.
-   Chứng chỉ.
-   Vai trò nghề nghiệp mục tiêu.
-   Lịch sử cập nhật.

### 3.2 Vision & Goals

Phân cấp:
`Vision → Strategic Pillar → Year Goal → Quarter Goal → Project/Task`.

Trường dữ liệu mục tiêu: - ID. - Tên. - Mô tả. - Nhóm: career,
technical, language, finance, health/lifestyle, asset. - Ngày bắt
đầu/kết thúc. - Mức ưu tiên. - Trạng thái. - Kết quả mong đợi. -
KPI/metric. - Mục tiêu cha. - Rủi ro/phụ thuộc. - Ghi chú.

### 3.3 Roadmap & Calendar

-   Timeline theo năm/quý/tháng/tuần.
-   Mốc thi chứng chỉ.
-   Lịch học.
-   Lịch dự án.
-   Đánh dấu giai đoạn OT cao/thấp.
-   Cảnh báo quá tải khi nhiều mục tiêu trùng nhau.

### 3.4 Learning Management

-   Danh sách kỹ năng.
-   Khóa học và tài liệu.
-   Study plan.
-   Thời lượng dự kiến/thực tế.
-   Quiz/mock score.
-   Ghi chú học tập.
-   Liên kết kỹ năng với mục tiêu nghề nghiệp.

### 3.5 Certification Tracker

-   Tên chứng chỉ.
-   Nhà cấp.
-   Phiên bản kỳ thi.
-   Điều kiện dự thi.
-   Ngày dự kiến/ngày thi thực tế.
-   Lệ phí và chi phí chuẩn bị.
-   Kết quả.
-   Ngày hết hạn/renewal nếu có.
-   Chính sách công ty: thưởng, công nhận, yêu cầu.
-   Tài liệu tham khảo và URL chính thức.

### 3.6 Project & Portfolio

-   Tên dự án.
-   Vấn đề cần giải quyết.
-   Vai trò thực tế.
-   Thành viên/quy mô.
-   Phạm vi và deliverables.
-   Công nghệ.
-   Kiến trúc.
-   Timeline.
-   Effort và chi phí.
-   Kết quả định lượng.
-   Bài học kinh nghiệm.
-   Link repository/demo/tài liệu.

### 3.7 Project Controls

-   WBS.
-   Task dependencies.
-   Gantt.
-   Milestone.
-   Planned effort vs actual effort.
-   Planned cost vs actual cost.
-   Resource allocation.
-   Risk register.
-   Change log.
-   EVM: PV, EV, AC, CPI, SPI, EAC.

### 3.8 Finance

-   Thu nhập.
-   Chi tiêu.
-   Tài sản/nợ.
-   Quỹ mục tiêu.
-   Ngân sách học tập.
-   Quỹ xe.
-   Quỹ nhà.
-   Đầu tư DCA.
-   Forecast và variance.

Không cần tích hợp tài khoản ngân hàng ở phiên bản đầu; nhập thủ công là
đủ.

### 3.9 Journal & Review

-   Daily log.
-   Weekly review.
-   Monthly review.
-   Quarterly review.
-   Annual review.
-   Decision log.
-   Lessons learned.

### 3.10 Dashboard

Hiển thị: - Tiến độ mục tiêu năm. - Mục tiêu quá hạn/nguy cơ trễ. - Giờ
học dự kiến/thực tế. - Tiến độ kỹ năng. - Chứng chỉ sắp thi. - Portfolio
hoàn thành. - Ngân sách học tập. - Tiến độ quỹ xe/nhà. - Workload và mức
độ quá tải.

## 4. MVP đề xuất

### MVP 1 --- quản lý mục tiêu và roadmap

-   Profile.
-   Goals phân cấp.
-   Tasks và milestones.
-   Calendar/timeline.
-   Weekly review.
-   Dashboard tiến độ.
-   Import/export Markdown/JSON.

### MVP 2 --- học tập và chứng chỉ

-   Learning plan.
-   Study log.
-   Mock exam scores.
-   Certification tracker.
-   Chi phí học tập.

### MVP 3 --- Project Controls và tài chính

-   Project portfolio.
-   WBS/Gantt.
-   Effort/cost tracking.
-   Risk register.
-   EVM dashboard.
-   Personal finance goals.

### MVP 4 --- AI assistant

-   Tóm tắt tuần/tháng.
-   Đề xuất điều chỉnh lịch dựa trên workload.
-   Phân tích chênh lệch kế hoạch/thực tế.
-   Tạo báo cáo tiến độ.
-   Hỏi đáp trên kho tài liệu cá nhân.

AI chỉ được đề xuất; không tự sửa mục tiêu, ngân sách hoặc dữ liệu quan
trọng khi chưa có xác nhận.

## 5. Mô hình dữ liệu gợi ý

Các entity: - `UserProfile` - `Skill` - `CareerGoal` - `Goal` -
`Milestone` - `Task` - `LearningResource` - `StudySession` -
`Certification` - `ExamAttempt` - `Project` - `ProjectMember` -
`WorkPackage` - `ProjectTask` - `ProjectCost` - `Risk` - `Metric` -
`JournalEntry` - `Review` - `IncomeRecord` - `ExpenseRecord` - `Asset` -
`GoalFund` - `DecisionLog`

Quan hệ quan trọng: - Goal có thể có parent goal. - Goal liên kết nhiều
task/milestone. - Skill liên kết với career goal, learning resource và
project. - Certification liên kết với skill và exam attempt. - Project
có work packages, costs, risks và metrics. - GoalFund liên kết với mục
tiêu tài chính.

## 6. KPI và công thức

-   Goal completion = số milestone hoàn thành / tổng milestone.
-   Study adherence = giờ học thực tế / giờ học kế hoạch.
-   Budget variance = actual cost − planned cost.
-   Schedule variance = actual completion − planned completion.
-   CPI = EV / AC.
-   SPI = EV / PV.
-   Savings rate = (income − expenses) / income.
-   Fund progress = current fund balance / target amount.

Cần hiển thị rõ dữ liệu thiếu; không tự xem dữ liệu chưa nhập là 0.

## 7. Yêu cầu phi chức năng

-   Backup và export dữ liệu.
-   Bảo mật, xác thực và phân quyền.
-   Mã hóa dữ liệu nhạy cảm khi lưu trữ/truyền tải.
-   Audit log cho thay đổi dữ liệu tài chính và mục tiêu.
-   Timezone Asia/Ho_Chi_Minh.
-   Giao diện tiếng Việt trước; có thể mở rộng tiếng Anh/Nhật.
-   Responsive.
-   Không khóa dữ liệu vào một định dạng độc quyền.
-   Có thể triển khai local-first hoặc self-host trước khi dùng cloud.

## 8. Công nghệ tham khảo

Có thể tận dụng nền tảng quen thuộc: - Backend: Python FastAPI hoặc Java
Spring Boot. - Database: PostgreSQL. - Frontend: React/Next.js hoặc
Flutter nếu ưu tiên mobile. - Chart: thư viện chart phổ biến. -
Authentication: giải pháp tiêu chuẩn, tránh tự viết cơ chế mật khẩu. -
Deployment: Docker trước; sau đó cân nhắc AWS. - AI: tích hợp qua API
theo module riêng, có kiểm soát chi phí và dữ liệu.

Đây là lựa chọn tham khảo, không phải quyết định kiến trúc bắt buộc.

## 9. Nguyên tắc sản phẩm

-   Một nguồn dữ liệu thống nhất.
-   Kế hoạch có thể thay đổi và có lịch sử.
-   Phân biệt planned, in progress, blocked, completed, cancelled.
-   Có thể giải thích vì sao mục tiêu bị trễ.
-   Đo kết quả, không chỉ đo thời gian bỏ ra.
-   Tự động hóa những việc lặp lại nhưng giữ quyền quyết định cuối cùng
    cho người dùng.
