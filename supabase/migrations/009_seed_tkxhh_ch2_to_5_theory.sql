-- ============================================================================
-- Migration 009: Complete Theory Content for Chapters 2, 3, 4, 5
-- Course: Thống kê Xã hội học (slug: thong-ke-xa-hoi-hoc-hnue)
-- Source: Bài giảng Thống kê Xã hội học - Khoa Toán - Tin, ĐHSP Hà Nội (HNUE)
--         & Ngân hàng câu hỏi ôn tập Thống kê Xã hội học
-- ============================================================================

DO $migration$
DECLARE
    v_course_id uuid;
    v_section_id uuid;
    v_lesson_id uuid;

    -- ------------------------------------------------------------------------
    -- CHƯƠNG 2: MẪU NGẪU NHIÊN
    -- ------------------------------------------------------------------------
    v_ch2_desc text := 'Tổng hợp trọng tâm Chương 2 (HNUE): quần thể và mẫu, phân loại dữ liệu và 5 phương pháp lấy mẫu, bảng tần số – ghép lớp – biểu đồ, các số đo xu thế trung tâm, độ phân tán, ngoại lệ và mẹo Casio.';
    v_ch2_content text := $md_ch2$# Chương 2: Mẫu ngẫu nhiên

> **Trọng tâm ôn tập:** Phân biệt **quần thể vs mẫu**, **dữ liệu sơ cấp vs thứ cấp**, **5 phương pháp lấy mẫu**, cách tính **trung bình $\bar{x}$, trung vị $M_e$, mốt $M_o$, tứ phân vị $Q_1, Q_2, Q_3$, phương sai mẫu $s^2$, độ lệch mẫu $s$** cho cả bảng tần số rời rạc lẫn bảng ghép lớp, **quy tắc phát hiện ngoại lệ (outlier)** và bấm máy Casio.

---

## 1. Quần thể, mẫu và các bài toán thống kê

| Khái niệm | Định nghĩa & Ký hiệu | Ví dụ minh họa |
| :--- | :--- | :--- |
| **Quần thể (Tổng thể)** | Toàn bộ các cá thể / phần tử thuộc đối tượng nghiên cứu (kích thước $N$). | Toàn bộ sinh viên ĐHSP Hà Nội. |
| **Mẫu** | Tập con gồm $n$ phần tử được chọn từ quần thể để trực tiếp quan sát ($n$ là **cỡ mẫu / kích thước mẫu**). | Chọn ngẫu nhiên $200$ sinh viên ĐHSP Hà Nội để khảo sát. |

**3 giai đoạn của nghiên cứu thống kê:**
1. **Thu thập thông tin** (chọn mẫu, đo lường/khảo sát).
2. **Sắp xếp, trình bày dữ liệu** (lập bảng tần số, vẽ biểu đồ, tính các đại lượng đặc trưng mẫu).
3. **Phân tích và suy diễn thống kê** (ước lượng tham số, kiểm định giả thuyết, dự báo cho quần thể).

**3 bài toán suy diễn thống kê cơ bản:**
- **Ước lượng tham số** (Chương 3): dùng số liệu mẫu ước lượng trung bình $\mu$, tỉ lệ $p$ của quần thể.
- **Kiểm định giả thuyết** (Chương 4): dùng mẫu kiểm tra một nhận định / giả thuyết về quần thể.
- **Tương quan và hồi quy** (Chương 5): tìm mối liên hệ tuyến tính và mô hình dự báo giữa các biến.

---

## 2. Dữ liệu và phương pháp lấy mẫu

### 2.1. Phân loại biến số và dữ liệu

- **Theo tính chất đo lường:**
  - **Biến định tính (phân loại):** phản ánh thuộc tính, nhãn; gồm *không xếp thứ tự được* (giới tính, dân tộc, size áo XS/S/M/L) và *xếp thứ tự được* (học lực Giỏi/Khá/Trung bình, mức độ hài lòng).
  - **Biến định lượng (bằng số):** gồm *rời rạc* (số con, số sách đã đọc, số xe máy) và *liên tục* (chiều cao, cân nặng, thu nhập, tuổi thọ).
- **Theo nguồn thu thập:**

| Loại dữ liệu | Khái niệm | Phương pháp / Nguồn thu thập | Ưu & Nhược điểm chính |
| :--- | :--- | :--- | :--- |
| **Dữ liệu sơ cấp** | Dữ liệu **mới**, do chính người nghiên cứu trực tiếp thu thập cho mục tiêu hiện tại. | **Trực tiếp:** Phỏng vấn (lời nói), Quan sát (hành vi). **Gián tiếp:** Bảng hỏi/phiếu khảo sát, phân tích tư liệu sơ cấp. | Phù hợp mục tiêu nghiên cứu, tin cậy cao; nhưng tốn thời gian và chi phí. |
| **Dữ liệu thứ cấp** | Dữ liệu **đã có sẵn**, được thu thập từ trước phục vụ mục đích khác. | Niên giám thống kê, báo cáo điều tra dân số, tài liệu lưu trữ, công trình đã công bố. | Nhanh, rẻ, tiện lợi; nhưng có thể cũ, thiếu chi tiết hoặc sai khác định nghĩa. |

### 2.2. Lấy mẫu hoàn lại và các phương pháp chọn mẫu đại diện

- **Lấy mẫu có hoàn lại:** mỗi phần tử lấy ra được trả lại quần thể trước khi chọn phần tử tiếp theo (một phần tử có thể xuất hiện nhiều lần).
- **Lấy mẫu không hoàn lại:** phần tử đã chọn không được trả lại quần thể. *(Lưu ý: khi quần thể rất lớn và cỡ mẫu $n$ nhỏ, sự khác biệt giữa hai cách là không đáng kể).*
- **5 phương pháp lấy mẫu xác suất phổ biến:**
  1. **Ngẫu nhiên giản đơn:** mọi phần tử (hoặc mọi mẫu cỡ $n$) đều có cơ hội được chọn như nhau (bốc thăm, quay số).
  2. **Lấy mẫu phân tầng (Stratified):** chia quần thể thành các tầng đồng nhất theo một tiêu chí (giới tính, khối lớp, vùng miền), rồi lấy mẫu ngẫu nhiên trong từng tầng.
  3. **Lấy mẫu theo cụm (Cluster):** chia quần thể thành nhiều cụm tự nhiên (lớp học, tổ dân phố, trường học), chọn ngẫu nhiên một số cụm rồi khảo sát toàn bộ phần tử trong các cụm đó.
  4. **Lấy mẫu hệ thống (Systematic):** đánh số từ $1$ đến $N$, chọn bước nhảy $k \approx N/n$; chọn ngẫu nhiên $1$ phần tử đầu trong $k$ phần tử đầu tiên, sau đó cứ cách $k$ phần tử lấy $1$ phần tử.
  5. **Lấy mẫu nhiều tầng / nhiều giai đoạn:** kết hợp chọn cụm lớn $\rightarrow$ cụm nhỏ $\rightarrow$ cá thể (thường dùng khi điều tra quy mô toàn quốc/tỉnh).

---

## 3. Trình bày dữ liệu thống kê

### 3.1. Bảng tần số, tần suất và phân nhóm dữ liệu

Với mẫu cỡ $n$ gồm các giá trị $x_1, x_2, \dots, x_k$ có tần số tương ứng $n_1, n_2, \dots, n_k$ ($\sum_{i=1}^k n_i = n$):
- **Tần suất (tỉ lệ):** $f_i = \frac{n_i}{n}$ ($\sum f_i = 1$). **Tỉ lệ phần trăm:** $f_i \times 100\%$.
- **Tần số tích lũy (tần suất tích lũy):** cộng dồn tần số (tần suất) từ nhóm nhỏ nhất đến nhóm đang xét.
- **Chia khoảng ghép lớp (khi có nhiều giá trị rời rạc khác nhau hoặc dữ liệu liên tục):**
  - Số khoảng tối ưu: $k \approx \sqrt{n}$.
  - Độ dài mỗi khoảng: $h \approx \frac{x_{\max} - x_{\min}}{\sqrt{n}}$.

### 3.2. Biểu đồ cơ bản

- **Biểu đồ thân và lá (Stem-and-leaf):** giữ nguyên được từng giá trị gốc.
  - Bước 1: Chọn chữ số hàng cao làm **thân**, chữ số hàng thấp (thường là chữ số cuối) làm **lá**.
  - Bước 2: Liệt kê các thân theo thứ tự tăng dần theo cột dọc, gạch phân cách bên phải.
  - Bước 3: Ghi các lá tương ứng sang bên phải từng thân.
  - Bước 4: Sắp xếp các lá trên mỗi hàng theo thứ tự tăng dần.
- **Biểu đồ cột (Bar chart):** chiều cao cột biểu diễn tần số hoặc tỉ lệ của từng nhóm/giá trị.
- **Biểu đồ hình tròn (Pie chart):** dùng cho dữ liệu phân loại theo tỉ lệ; góc ở tâm hình quạt ứng với nhóm thứ $i$ là:
  $$\alpha_i = f_i \times 360^\circ = \frac{n_i}{n} \times 360^\circ$$

> **Mẹo đọc bài tỉ lệ từ bảng/biểu đồ:** Đọc thật kỹ giới từ điều kiện như **"trên $2$"** (chỉ lấy $3, 4,\dots$, không lấy $2$), **"dưới $34$"** (không lấy $34$), **"từ $6\text{ m}$ trở lên"** (có lấy $6\text{ m}$).

---

## 4. Các đặc trưng đo lường xu thế trung tâm

### 4.1. Trung bình mẫu ($\bar{x}$)

$$\bar{x} = \frac{x_1 + x_2 + \dots + x_n}{n} = \frac{1}{n}\sum_{i=1}^k n_i x_i$$

- **Với bảng dữ liệu ghép lớp $[a_i; a_{i+1})$:** thay $x_i$ bằng **giá trị đại diện (tâm lớp)** $c_i = \frac{a_i + a_{i+1}}{2}$.
- **Ý nghĩa:** Phản ánh mức độ trung bình của mẫu, nhưng **rất nhạy với giá trị ngoại lệ** (chênh lệch quá lớn). Khi có giá trị quá lớn/nhỏ bất thường, nên dùng **trung vị** thay cho trung bình.

### 4.2. Trung vị mẫu ($M_e$ hay $Q_2$)

- **Dữ liệu liệt kê / bảng tần số rời rạc:** sắp xếp toàn bộ $n$ quan sát theo thứ tự **không giảm** $x_1^* \le x_2^* \le \dots \le x_n^*$:
  - Nếu $n = 2k + 1$ (lẻ): $M_e = x_{k+1}^*$ (số hạng đứng chính giữa ở vị trí $\frac{n+1}{2}$).
  - Nếu $n = 2k$ (chẵn): $M_e = \frac{x_k^* + x_{k+1}^*}{2}$ (trung bình cộng hai số hạng ở vị trí $\frac{n}{2}$ và $\frac{n}{2}+1$).
- **Dữ liệu ghép lớp:** Tìm nhóm $[a_j; a_{j+1})$ đầu tiên có **tần số tích lũy $\ge \frac{n}{2}$**. Đặt $C = n_1 + \dots + n_{j-1}$ là tổng tần số các nhóm đứng trước nhóm đó:
  $$M_e \approx a_j + \frac{\frac{n}{2} - C}{n_j} \cdot (a_{j+1} - a_j)$$

### 4.3. Mốt ($M_o$)

- **Dữ liệu rời rạc / định tính:** là **giá trị (hoặc tên nhóm/cỡ)** có **tần số lớn nhất**.
  > **Cảnh báo bẫy thi:** Nếu size áo `M` bán được nhiều nhất với $24$ chiếc thì $M_o = \text{M}$ (KHÔNG phải $24$!). Một mẫu có thể có $1$, nhiều hơn $1$ hoặc không có mốt.
- **Dữ liệu ghép lớp:** Gọi nhóm $[l_m; l_m + w_m)$ là **nhóm mốt** (nhóm có tần số $n_m$ lớn nhất, bề rộng $w_m$), các nhóm kề trước và kề sau có tần số lần lượt là $n_{m-1}$ và $n_{m+1}$:
  $$M_o \approx l_m + \frac{n_m - n_{m-1}}{(n_m - n_{m-1}) + (n_m - n_{m+1})} \cdot w_m$$
  *(Quy ước: nếu nhóm mốt là nhóm đầu tiên thì $n_{m-1} = 0$; nếu là nhóm cuối cùng thì $n_{m+1} = 0$).*

### 4.4. Tứ phân vị ($Q_1, Q_2, Q_3$)

- **Dữ liệu rời rạc:** Sau khi sắp không giảm $x_1^* \le \dots \le x_n^*$:
  - $Q_2 = M_e$ (trung vị toàn mẫu).
  - Chia dữ liệu thành nửa trái (các phần tử nhỏ hơn vị trí $Q_2$) và nửa phải (các phần tử lớn hơn vị trí $Q_2$; nếu $n$ lẻ thì **bỏ qua phần tử chính giữa** khi lấy hai nửa).
  - $Q_1$ là trung vị của nửa trái; $Q_3$ là trung vị của nửa phải.
- **Dữ liệu ghép lớp ($k \in \{1, 2, 3\}$):** Tìm nhóm $[a_k; b_k)$ đầu tiên có tần số tích lũy $\ge \frac{kn}{4}$, gọi $C$ là tổng tần số các nhóm đứng trước nó:
  $$Q_k \approx a_k + \frac{\frac{kn}{4} - C}{n_k} \cdot (b_k - a_k)$$

---

## 5. Các đặc trưng đo độ phân tán & Giá trị ngoại lệ

### 5.1. Phương sai mẫu ($s^2$) và Độ lệch mẫu ($s$)

Đo mức độ phân tán của các số liệu quanh trung bình $\bar{x}$ (chia cho **$n - 1$**, không chia cho $n$):

$$s^2 = \frac{1}{n-1}\sum_{i=1}^n (x_i - \bar{x})^2 = \frac{1}{n-1}\left[\sum_{i=1}^n x_i^2 - \frac{1}{n}\left(\sum_{i=1}^n x_i\right)^2\right]$$

- **Với bảng tần số / bảng ghép lớp:** thay $\sum x_i$ bằng $\sum n_i x_i$ và $\sum x_i^2$ bằng $\sum n_i x_i^2$ (ghép lớp dùng tâm $c_i$).
- **Độ lệch mẫu (độ lệch chuẩn mẫu):**
  $$s = \sqrt{s^2}$$

### 5.2. Phạm vi mẫu, khoảng tứ phân vị và ngoại lệ (Outlier)

- **Phạm vi mẫu (khoảng biến thiên):** $R = x_{\max} - x_{\min}$.
- **Khoảng tứ phân vị:** $\Delta_Q = Q_3 - Q_1$ (đo độ phân tán của $50\%$ dữ liệu ở vùng giữa, ít bị ảnh hưởng bởi ngoại lệ).
- **Quy tắc xác định giá trị ngoại lệ (Outlier):** Một giá trị $x$ trong mẫu được coi là ngoại lệ nếu:
  $$x < Q_1 - 1{,}5\,\Delta_Q \quad \text{hoặc} \quad x > Q_3 + 1{,}5\,\Delta_Q$$

### 5.3. Mẹo bấm máy Casio tính nhanh $\bar{x}$, $s$ và $s^2$

- **Bật cột tần số (Frequency):**
  - *Casio FX-580VN X:* `SHIFT` $\rightarrow$ `MENU` $\rightarrow$ `▼` $\rightarrow$ `3: Thống kê` $\rightarrow$ `1: Bật`.
  - *Casio FX-570VN PLUS:* `SHIFT` $\rightarrow$ `MODE` $\rightarrow$ `▼` $\rightarrow$ `4: STAT` $\rightarrow$ `1: ON`.
- **Nhập dữ liệu & đọc kết quả:**
  - Chọn chế độ `1-Variable` (`MENU` $\rightarrow$ `6` $\rightarrow$ `1` trên 580VN X; `MODE` $\rightarrow$ `3` $\rightarrow$ `1` trên 570VN PLUS).
  - Nhập cột `X` (với ghép lớp nhập tâm lớp $c_i$) và cột `Freq` ($n_i$).
  - Đọc kết quả: **`x̄`** là trung bình mẫu $\bar{x}$; **`sx`** là **độ lệch mẫu $s$**; lấy `sx` bình phương ra **phương sai mẫu $s^2$**.
  > **Tuyệt đối không lấy $\sigma x$** trên màn hình máy tính vì $\sigma x$ chia cho $n$ chứ không chia cho $n-1$!

---

## 6. Ví dụ nhanh & Bảng tra cứu Chương 2

**Ví dụ:** Cho mẫu gồm $17$ số đã sắp tăng dần: $1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 10$. Tìm $\Delta_Q$ và số giá trị ngoại lệ.
- $n = 17 \Rightarrow Q_2 = x_9^* = 3$.
- Nửa trái ($8$ số): $1, 2, 2, 2, 2, 2, 3, 3 \Rightarrow Q_1 = \frac{2 + 2}{2} = 2$.
- Nửa phải ($8$ số): $4, 4, 4, 5, 5, 6, 6, 10 \Rightarrow Q_3 = \frac{5 + 5}{2} = 5$.
- $\Delta_Q = 5 - 2 = 3$. Ngưỡng trên: $Q_3 + 1{,}5\,\Delta_Q = 5 + 4{,}5 = 9{,}5$; ngưỡng dưới: $2 - 4{,}5 = -2{,}5$.
- Chỉ có $10 > 9{,}5 \Rightarrow$ có **$1$ giá trị ngoại lệ** là $10$.

| Đề bài hỏi | Ký hiệu & Công thức cần dùng | Lưu ý tránh sai sót |
| :--- | :--- | :--- |
| Trung bình mẫu ($\bar{x}$) | $\frac{1}{n}\sum n_i x_i$ (ghép lớp dùng $c_i = \frac{a_i+b_i}{2}$) | Kiểm tra đúng tổng cỡ mẫu $n = \sum n_i$. |
| Trung vị mẫu ($M_e$) | Rời rạc: sắp tăng; ghép lớp: $a_j + \frac{n/2 - C}{n_j}(a_{j+1} - a_j)$ | Rời rạc có bảng tần số nhớ cộng dồn tần số thay vì chỉ lấy giá trị giữa bảng. |
| Mốt ($M_o$) | Giá trị có tần số max; ghép lớp: công thức $l_m + \dots$ | Trả lời **giá trị của $X$**, không trả lời tần số; đầu/cuối bảng lấy $n_{m\mp 1}=0$. |
| Khoảng tứ phân vị ($\Delta_Q$) | $\Delta_Q = Q_3 - Q_1$ | Khi $n$ lẻ, bỏ $Q_2$ ra khỏi cả hai nửa trái/phải. |
| Giá trị ngoại lệ | $x < Q_1 - 1{,}5\Delta_Q$ hoặc $x > Q_3 + 1{,}5\Delta_Q$ | Tính kỹ $Q_1, Q_3$ trước khi áp ngưỡng $1{,}5\Delta_Q$. |
| Phương sai / Độ lệch mẫu | $s^2 = \frac{1}{n-1}\sum n_i(x_i - \bar{x})^2$, $s = \sqrt{s^2}$ | Trên Casio đọc **`sx`** (chia $n-1$), không đọc `σx` (chia $n$). |$md_ch2$;

    -- ------------------------------------------------------------------------
    -- CHƯƠNG 3: KHOẢNG ƯỚC LƯỢNG
    -- ------------------------------------------------------------------------
    v_ch3_desc text := 'Tổng hợp trọng tâm Chương 3 (HNUE): khái niệm và quy luật độ dài khoảng ước lượng, bảng tra phân vị chuẩn z và Student t, khoảng ước lượng trung bình (3 trường hợp), tỉ lệ và tìm cỡ mẫu tối thiểu.';
    v_ch3_content text := $md_ch3$# Chương 3: Khoảng ước lượng

> **Trọng tâm ôn tập:** Hiểu ý nghĩa **độ tin cậy $1-\alpha$** và **độ dài khoảng ước lượng $2\varepsilon$**, thành thạo **3 trường hợp ước lượng trung bình $\mu$**, **ước lượng tỉ lệ $p$**, và **bài toán tìm cỡ mẫu tối thiểu $n$** (đặc biệt phân biệt *"sai số $\varepsilon$"* với *"độ dài không quá $L$"*).

---

## 1. Khái niệm và tính chất khoảng ước lượng

- **Định nghĩa:** Với độ tin cậy $1 - \alpha$ (thường $90\%, 95\%, 98\%, 99\%$), khoảng $(\theta_1; \theta_2)$ tính từ mẫu được gọi là **khoảng ước lượng** của tham số quần thể $\theta$ nếu:
  $$P\big[\theta \in (\theta_1; \theta_2)\big] = 1 - \alpha$$
- **Cấu trúc của khoảng ước lượng đối xứng:**
  $$(\hat{\theta} - \varepsilon\,;\; \hat{\theta} + \varepsilon)$$
  - $\hat{\theta}$: ước lượng điểm (tâm khoảng, là $\bar{x}$ hoặc $f_n$).
  - $\varepsilon$: **sai số ước lượng** (còn gọi là *độ chính xác* hoặc bán kính khoảng).
  - $L = \theta_2 - \theta_1 = 2\varepsilon$: **độ dài khoảng ước lượng**.
- **Ý nghĩa xác suất:** Nếu lặp lại việc lấy mẫu cỡ $n$ rất nhiều lần rồi dựng khoảng ước lượng theo cùng quy tắc, khoảng $(1 - \alpha)\times 100\%$ số khoảng dựng được sẽ chứa tham số thực $\theta$.

### Quy luật thay đổi độ dài khoảng ước lượng (hay hỏi lý thuyết)

1. **Cùng mẫu số liệu ($n$ không đổi):** độ tin cậy $(1-\alpha)$ càng **cao** $\Rightarrow z_{\alpha/2}$ (hoặc $t_{\alpha/2; n-1}$) càng lớn $\Rightarrow$ khoảng ước lượng càng **dài (rộng)** hơn. Ngược lại, độ tin cậy thấp hơn cho khoảng **ngắn** hơn.
2. **Cùng độ tin cậy:** cỡ mẫu $n$ càng **lớn** $\Rightarrow$ mẫu số $\sqrt{n}$ càng lớn $\Rightarrow$ độ dài khoảng ước lượng càng **giảm (ngắn lại)**.
   - *Chú ý:* Nếu tăng cỡ mẫu gấp đôi ($2n$), độ dài giảm $\sqrt{2}$ lần chứ **không** giảm một nửa (muốn độ dài giảm $2$ lần phải tăng cỡ mẫu gấp $4$ lần).
3. **Các yếu tố KHÔNG ảnh hưởng độ dài:** Độ dài khoảng ước lượng **không phụ thuộc** vào trung bình mẫu $\bar{x}$ và **không phụ thuộc** vào kích thước toàn bộ quần thể.

---

## 2. Bảng tra phân vị chuẩn $z_\alpha$ và Student $t_{\alpha; df}$

Định nghĩa phân vị: $P(Z > z_\alpha) = \alpha$ với $Z \sim \mathcal{N}(0; 1)$, và $P(T_{df} > t_{\alpha; df}) = \alpha$ với phân phối Student có $df = n - 1$ bậc tự do.

| Độ tin cậy ($1 - \alpha$) | $\alpha$ | $\alpha/2$ (dùng cho KƯL) | Giá trị tới hạn $z_{\alpha/2}$ |
| :---: | :---: | :---: | :---: |
| $90\%$ | $0{,}10$ | $0{,}05$ | **$1{,}645$** |
| $95\%$ | $0{,}05$ | $0{,}025$ | **$1{,}96$** |
| $98\%$ | $0{,}02$ | $0{,}01$ | **$2{,}33$** |
| $99\%$ | $0{,}01$ | $0{,}005$ | **$2{,}58$** |
| $99{,}9\%$ | $0{,}001$ | $0{,}0005$ | **$3{,}291$** |

> **Cạm bẫy mức tra $\alpha/2$:** Khoảng ước lượng hai phía với độ tin cậy $95\%$ ($\alpha = 0{,}05$) phải tra **$z_{0{,}025} = 1{,}96$** (hoặc $t_{0{,}025; n-1}$), KHÔNG tra $z_{0{,}05} = 1{,}645$. Đề thi thường cho cả hai số để gây nhiễu!

---

## 3. Khoảng ước lượng cho trung bình quần thể ($\mu$)

| Trường hợp | Điều kiện nhận biết trong đề | Công thức khoảng ước lượng $\mu$ |
| :--- | :--- | :--- |
| **Bài toán 1** | $X \sim \mathcal{N}(\mu, \sigma^2)$ và **đã biết $\sigma$** (hoặc $\sigma^2$), mọi cỡ mẫu $n$ | $$\left(\bar{x} - z_{\alpha/2}\frac{\sigma}{\sqrt{n}}\,;\; \bar{x} + z_{\alpha/2}\frac{\sigma}{\sqrt{n}}\right)$$ |
| **Bài toán 2** | **Chưa biết $\sigma$**, mẫu cỡ **lớn** ($n \ge 30$), dùng độ lệch mẫu $s$ | $$\left(\bar{x} - z_{\alpha/2}\frac{s}{\sqrt{n}}\,;\; \bar{x} + z_{\alpha/2}\frac{s}{\sqrt{n}}\right)$$ |
| **Bài toán 3** | **Chưa biết $\sigma$**, mẫu cỡ **nhỏ** ($n < 30$ hay $n \le 30$), phân phối chuẩn | $$\left(\bar{x} - t_{\alpha/2;\, n-1}\frac{s}{\sqrt{n}}\,;\; \bar{x} + t_{\alpha/2;\, n-1}\frac{s}{\sqrt{n}}\right)$$ |

> **Hai lỗi sai hay gặp nhất:**
> 1. Nếu đề cho $n = 25$ (nhỏ) **nhưng đã biết $\sigma$** $\rightarrow$ vẫn áp dụng **Bài toán 1** (dùng $z_{\alpha/2}$, KHÔNG dùng $t$)! Chỉ dùng $t_{\alpha/2; n-1}$ khi **vừa cỡ nhỏ vừa chưa biết $\sigma$** (đề cho độ lệch mẫu $s$).
> 2. Nếu đề cho $X \sim \mathcal{N}(\mu, 25)$ hoặc phương sai $\sigma^2 = 25$ $\rightarrow$ nhớ lấy căn $\sigma = \sqrt{25} = 5$.

---

## 4. Khoảng ước lượng cho tỉ lệ ($p$)

Trong mẫu cỡ $n$, có $n_A$ phần tử mang tính chất $A$ $\Rightarrow$ **tần suất mẫu** $f_n = \frac{n_A}{n}$ (nếu đề cho dạng phần trăm, đổi sang thập phân, ví dụ $53\% = 0{,}53$).

Khoảng ước lượng cho tỉ lệ $p$ với độ tin cậy $1 - \alpha$ là:

$$\left(f_n - z_{\alpha/2}\sqrt{\frac{f_n(1 - f_n)}{n}}\,;\; f_n + z_{\alpha/2}\sqrt{\frac{f_n(1 - f_n)}{n}}\right)$$

---

## 5. Bài toán xác định cỡ mẫu tối thiểu ($n$)

Muốn dựng khoảng ước lượng có độ tin cậy $1 - \alpha$ với **sai số không vượt quá $\varepsilon$** (tức độ dài khoảng không quá $L = 2\varepsilon$):

| Tham số ước lượng | Điều kiện | Công thức cỡ mẫu tối thiểu |
| :--- | :--- | :--- |
| **Trung bình $\mu$** | Đã biết $\sigma$ (hoặc có $s$ từ điều tra sơ bộ) | $$n \ge \left(\frac{z_{\alpha/2}\,\sigma}{\varepsilon}\right)^2$$ |
| **Tỉ lệ $p$ (PP1)** | Đã có điều tra sơ bộ cho tỉ lệ $\hat{f}$ | $$n \ge \frac{z_{\alpha/2}^2\,\hat{f}(1 - \hat{f})}{\varepsilon^2}$$ |
| **Tỉ lệ $p$ (PP2)** | Không có điều tra sơ bộ (dùng $p(1-p) \le \frac{1}{4}$) | $$n \ge \frac{z_{\alpha/2}^2}{4\varepsilon^2}$$ |

*(Nhận xét: khi $p \approx 0{,}5$, hai phương pháp cho kết quả gần như nhau; khi $p$ gần $0$ hoặc $1$, PP1 tiết kiệm cỡ mẫu hơn PP2. Sau khi tính ra số thập phân, luôn **làm tròn lên** số nguyên gần nhất. Nếu giữ nguyên độ tin cậy và muốn độ chính xác tăng $k$ lần tức sai số giảm $k$ lần $\varepsilon' = \varepsilon / k$ thì phải tăng cỡ mẫu lên **$k^2$ lần**: $n' = k^2 n$).*

> **Bài toán ngược tìm độ tin cậy $1 - \alpha$ khi biết sai số $\varepsilon$:** Từ $\varepsilon = z_{\alpha/2}\frac{\sigma}{\sqrt{n}} \Rightarrow z_{\alpha/2} = \frac{\varepsilon\sqrt{n}}{\sigma}$, sau đó đối chiếu bảng chuẩn để suy ra $1 - \alpha$.
>
> **Cảnh báo phân biệt $\varepsilon$ và độ dài $L$ (cực kỳ quan trọng!):**
> - Đề viết: *"với độ chính xác $25$ giờ"* hoặc *"với sai số $0{,}05$"* $\Rightarrow \varepsilon = 25$ hoặc $\varepsilon = 0{,}05$.
> - Đề viết: *"khoảng ước lượng có **độ dài không quá** $0{,}8$"* $\Rightarrow 2\varepsilon \le 0{,}8 \Rightarrow \varepsilon = \frac{0{,}8}{2} = 0{,}4$!

---

## 6. Ví dụ mẫu & Bảng tra cứu nhanh Chương 3

**Ví dụ 1 (Phân biệt $\sigma$ biết vs chưa biết ở mẫu nhỏ):** Đo $25$ chai nước ($X \sim \mathcal{N}$), được $\bar{x} = 320$, **độ lệch mẫu $s = 10$**. Độ tin cậy $95\%$.
- Vì chưa biết $\sigma$ và $n = 25 < 30$ $\Rightarrow$ dùng $t_{0{,}025;\, 24} = 2{,}0639$:
  $$\varepsilon = 2{,}0639 \cdot \frac{10}{\sqrt{25}} \approx 4{,}13 \Rightarrow (315{,}87;\; 324{,}13)$$

**Ví dụ 2 (Phân biệt độ dài vs sai số khi tìm $n$):** Cần cân tối thiểu bao nhiêu bao gạo ($\sigma = 1\text{ kg}$) để khoảng ước lượng trung bình với độ tin cậy $95\%$ có **độ dài không quá $0{,}8\text{ kg}$**?
- Độ dài $2\varepsilon \le 0{,}8 \Rightarrow \varepsilon = 0{,}4$; $z_{0{,}025} = 1{,}96 \Rightarrow n \ge \left(\frac{1{,}96 \cdot 1}{0{,}4}\right)^2 = 4{,}9^2 = 24{,}01 \Rightarrow$ chọn **$n = 25$** (nếu đề hỏi sai số $\varepsilon = 0{,}8$ sẽ ra $6{,}0025 \approx 7$, sai bẫy!).

| Đề bài hỏi | Dữ kiện nhận dạng | Chọn công thức |
| :--- | :--- | :--- |
| KƯL trung bình $\mu$ | Biết $\sigma$ (hoặc $\sigma^2$) | $\bar{x} \mp z_{\alpha/2}\frac{\sigma}{\sqrt{n}}$ |
| KƯL trung bình $\mu$ | Chưa biết $\sigma$, có $s$, $n \ge 30$ | $\bar{x} \mp z_{\alpha/2}\frac{s}{\sqrt{n}}$ |
| KƯL trung bình $\mu$ | Chưa biết $\sigma$, có $s$, $n < 30$ | $\bar{x} \mp t_{\alpha/2;\, n-1}\frac{s}{\sqrt{n}}$ |
| KƯL tỉ lệ $p$ | Cho $n_A / n$ hoặc tỉ lệ mẫu $f_n$ | $f_n \mp z_{\alpha/2}\sqrt{\frac{f_n(1-f_n)}{n}}$ |
| Cỡ mẫu $n$ cho $\mu$ | Biết $\sigma$, tin cậy $1-\alpha$, sai số $\varepsilon$ | $n \ge \left(\frac{z_{\alpha/2}\sigma}{\varepsilon}\right)^2$ (nếu cho độ dài $L$ thì $\varepsilon = L/2$) |
| Cỡ mẫu $n$ cho $p$ | Có $\hat{f}$ sơ bộ / Không có $\hat{f}$ | $\frac{z_{\alpha/2}^2\hat{f}(1-\hat{f})}{\varepsilon^2}$ / $\frac{z_{\alpha/2}^2}{4\varepsilon^2}$ |
| Tìm độ tin cậy $1-\alpha$ | Biết $n$, $\sigma$ (hoặc $s$), sai số $\varepsilon$ | Tính $z_{\alpha/2} = \frac{\varepsilon\sqrt{n}}{\sigma}$ rồi tra bảng chuẩn |$md_ch3$;

    -- ------------------------------------------------------------------------
    -- CHƯƠNG 4: KIỂM ĐỊNH GIẢ THUYẾT THỐNG KÊ
    -- ------------------------------------------------------------------------
    v_ch4_desc text := 'Tổng hợp trọng tâm Chương 4 (HNUE): giả thuyết H0 và đối thuyết H1, sai lầm loại I và II, quy trình 6 bước kiểm định, bảng miền bác bỏ 1 phía – 2 phía, kiểm định 1 mẫu và so sánh 2 mẫu cho trung bình và tỉ lệ.';
    v_ch4_content text := $md_ch4$# Chương 4: Kiểm định giả thuyết thống kê

> **Trọng tâm ôn tập:** Phân biệt **sai lầm loại I vs loại II**, lập đúng cặp **$H_0, H_1$** ($=$ vs $\ne, >, <$), nhớ **quy trình 6 bước**, chọn đúng **$Z_0$ vs $T_0$** và **giá trị tới hạn 1 phía ($z_\alpha$) vs 2 phía ($z_{\alpha/2}$)** cho cả bài toán **1 mẫu** và **so sánh 2 mẫu**.

---

## 1. Giả thuyết thống kê và hai loại sai lầm

### 1.1. Giả thuyết gốc ($H_0$) và Đối thuyết ($H_1$)

- **Giả thuyết gốc ($H_0$):** nhận định mặc định / hiện trạng ban đầu, **luôn chứa dấu bằng**, có dạng $H_0: \theta = \theta_0$ (hoặc $\mu_X = \mu_Y$, $p_X = p_Y$).
- **Đối thuyết ($H_1$):** khẳng định đối lập hoặc điều ta muốn chứng minh / nghi ngờ thay đổi:
  - **Kiểm định hai phía:** $H_1: \theta \ne \theta_0$ *(từ khóa: "khác", "thay đổi", "có đạt chuẩn không")*.
  - **Kiểm định một phía phải:** $H_1: \theta > \theta_0$ *(từ khóa: "tăng", "cao hơn", "lớn hơn")*.
  - **Kiểm định một phía trái:** $H_1: \theta < \theta_0$ *(từ khóa: "giảm", "nhỏ hơn", "thấp hơn")*.

### 1.2. Sai lầm loại I, Sai lầm loại II và Mức ý nghĩa $\alpha$

| Quyết định từ mẫu $\backslash$ Thực tế quần thể | $H_0$ Đúng | $H_0$ Sai ($H_1$ Đúng) |
| :--- | :--- | :--- |
| **Chấp nhận (không bác bỏ) $H_0$** | Quyết định đúng | **Sai lầm loại II** |
| **Bác bỏ $H_0$ (ủng hộ $H_1$)** | **Sai lầm loại I** (xác suất $\le \alpha$) | Quyết định đúng |

- **Mức ý nghĩa $\alpha$:** là xác suất mắc **sai lầm loại I** (bác bỏ $H_0$ trong khi $H_0$ đúng); thông thường chọn $\alpha = 0{,}05$ ($5\%$) hoặc $\alpha = 0{,}01$ ($1\%$).

---

## 2. Quy trình kiểm định 6 bước chuẩn HNUE

1. **Gọi tham số:** xác định rõ đại lượng $\mu$ (trung bình) hoặc $p$ (tỉ lệ) của quần thể cần nghiên cứu.
2. **Đặt giả thuyết:** viết cặp $H_0$ và $H_1$ phù hợp với câu hỏi.
3. **Tóm tắt số liệu mẫu:** ghi $n$, $\bar{x}$ (hoặc $f_n = k/n$), $\sigma$ (hoặc $s$), mức ý nghĩa $\alpha$.
4. **Tính giá trị thống kê kiểm định:** $Z_0$ hoặc $T_0$ theo bảng công thức bên dưới.
5. **Xác định giá trị tới hạn & miền bác bỏ $S$:**
   - So sánh dựa vào dấu của $H_1$:
     - Nếu $H_1$ là **$\ne$ (hai phía):** tra mức **$\alpha/2$** $\rightarrow$ bác bỏ $H_0$ khi $\lvert Z_0\rvert > z_{\alpha/2}$ (hoặc $\lvert T_0\rvert > t_{\alpha/2;\, df}$).
     - Nếu $H_1$ là **$>$ (một phía phải):** tra mức **$\alpha$** $\rightarrow$ bác bỏ $H_0$ khi $Z_0 > z_\alpha$ (hoặc $T_0 > t_{\alpha;\, df}$).
     - Nếu $H_1$ là **$<$ (một phía trái):** tra mức **$\alpha$** $\rightarrow$ bác bỏ $H_0$ khi $Z_0 < -z_\alpha$ (hoặc $T_0 < -t_{\alpha;\, df}$).
6. **Kết luận:**
   - Nếu thống kê **rơi vào miền bác bỏ $S$**: Bác bỏ $H_0$ $\rightarrow$ *"Với mức ý nghĩa $\alpha$, **có đủ căn cứ** để kết luận $H_1$."*
   - Nếu thống kê **không rơi vào $S$**: Chưa bác bỏ $H_0$ $\rightarrow$ *"Với mức ý nghĩa $\alpha$, **không đủ căn cứ** để kết luận $H_1$."*

> **Lưu ý tra bảng chuẩn:** $z_{0{,}05} = 1{,}645$ (một số slide làm tròn $1{,}65$); $z_{0{,}025} = 1{,}96$; $z_{0{,}01} = 2{,}33$; $z_{0{,}005} = 2{,}58$.

---

## 3. Kiểm định tham số cho 1 mẫu

### 3.1. Kiểm định trung bình 1 mẫu ($H_0: \mu = \mu_0$)

| Trường hợp | Điều kiện | Thống kê kiểm định | Phân vị so sánh |
| :--- | :--- | :---: | :--- |
| **Bài toán 1** | $X \sim \mathcal{N}(\mu, \sigma^2)$, **đã biết $\sigma$** | $$Z_0 = \frac{\bar{x} - \mu_0}{\sigma / \sqrt{n}}$$ | Chuẩn $z_{\alpha/2}$ hoặc $\pm z_\alpha$ |
| **Bài toán 2** | **Chưa biết $\sigma$**, cỡ mẫu **lớn** ($n \ge 30$), có $s$ | $$Z_0 = \frac{\bar{x} - \mu_0}{s / \sqrt{n}}$$ | Chuẩn $z_{\alpha/2}$ hoặc $\pm z_\alpha$ |
| **Bài toán 3** | **Chưa biết $\sigma$**, cỡ mẫu **nhỏ** ($n < 30$), phân phối chuẩn | $$T_0 = \frac{\bar{x} - \mu_0}{s / \sqrt{n}}$$ | Student $t_{\alpha/2;\, n-1}$ hoặc $\pm t_{\alpha;\, n-1}$ |

### 3.2. Kiểm định tỉ lệ 1 mẫu ($H_0: p = p_0$)

Với tần suất mẫu $f_n = \frac{n_A}{n}$:

$$Z_0 = \frac{f_n - p_0}{\sqrt{\dfrac{p_0(1 - p_0)}{n}}} = \frac{f_n - p_0}{\sqrt{p_0(1 - p_0)}}\sqrt{n}$$

> **Chú ý 2 lỗi kinh điển ở kiểm định tỉ lệ:**
> 1. Dưới mẫu số dùng **$p_0(1 - p_0)$** (giả thuyết $H_0$), **KHÔNG** dùng $f_n(1 - f_n)$ như ở Chương 3!
> 2. Đổi phần trăm ra số thập phân trước khi tính (ví dụ $20\% \rightarrow p_0 = 0{,}2$).

---

## 4. Kiểm định so sánh 2 mẫu

### 4.1. So sánh 2 giá trị trung bình ($H_0: \mu_X = \mu_Y$)

- **Trường hợp 1 (đã biết $\sigma_X, \sigma_Y$ hoặc cả hai mẫu cỡ lớn $n_X, n_Y \ge 30$ thay $\sigma$ bằng $s$):**
  $$Z_0 = \frac{\bar{x} - \bar{y}}{\sqrt{\dfrac{\sigma_X^2}{n_X} + \dfrac{\sigma_Y^2}{n_Y}}}$$
  So sánh với $z_{\alpha/2}$ (hai phía) hoặc $\pm z_\alpha$ (một phía).
- **Trường hợp 2 (chưa biết $\sigma_X, \sigma_Y$, giả sử $\sigma_X = \sigma_Y$, hai mẫu chuẩn độc lập):**
  $$T_0 = \frac{\bar{x} - \bar{y}}{s_p\sqrt{\dfrac{1}{n_X} + \dfrac{1}{n_Y}}}, \quad \text{với } s_p^2 = \frac{(n_X - 1)s_X^2 + (n_Y - 1)s_Y^2}{n_X + n_Y - 2}$$
  So sánh với phân vị Student có **$df = n_X + n_Y - 2$** bậc tự do ($t_{\alpha/2;\, n_X+n_Y-2}$ hoặc $\pm t_{\alpha;\, n_X+n_Y-2}$).

### 4.2. So sánh 2 tỉ lệ ($H_0: p_X = p_Y$)

Gọi $f_X = \frac{k_X}{n_X}$, $f_Y = \frac{k_Y}{n_Y}$ và **tỉ lệ gộp chung** $f = \frac{k_X + k_Y}{n_X + n_Y}$:

$$Z_0 = \frac{f_X - f_Y}{\sqrt{f(1 - f)\left(\dfrac{1}{n_X} + \dfrac{1}{n_Y}\right)}}$$

So sánh với $z_{\alpha/2}$ (hai phía) hoặc $\pm z_\alpha$ (một phía).

---

## 5. Ví dụ mẫu & Bảng tra cứu nhanh Chương 4

**Ví dụ (Cẩn thận $\sigma^2$ vs $\sigma$ và kiểm định 1 phía trái):** Trọng lượng quy định của thanh sô cô la là $\mu_0 = 250\text{ g}$, biết $X \sim \mathcal{N}(\mu, 25)$. Cân $16$ thanh được $\bar{x} = 244\text{ g}$. Với $\alpha = 0{,}05$, kiểm tra xem trọng lượng thực tế có **nhỏ hơn** quy định không?
- Đặt $H_0: \mu = 250$, $H_1: \mu < 250$ (một phía trái $\Rightarrow$ so với $-z_{0{,}05} = -1{,}645$).
- Vì $X \sim \mathcal{N}(\mu, 25)$ nên phương sai $\sigma^2 = 25 \Rightarrow \sigma = 5$ (đã biết $\sigma$ nên vẫn dùng $Z_0$ dù $n=16$).
- Tính $Z_0 = \frac{244 - 250}{5 / \sqrt{16}} = \frac{-6}{1{,}25} = -4{,}8$.
- Vì $Z_0 = -4{,}8 < -1{,}645 \Rightarrow$ bác bỏ $H_0$, tức **có đủ căn cứ** kết luận trọng lượng nhỏ hơn quy định.

| Dấu hiệu trong đề bài | $H_1$ tương ứng | Ngưỡng tra (với mức $\alpha$) | Miền bác bỏ $H_0$ |
| :--- | :--- | :--- | :--- |
| "khác", "thay đổi", "đạt chuẩn không" | $\theta \ne \theta_0$ | $z_{\alpha/2}$ hoặc $t_{\alpha/2;\, df}$ | $\lvert Z_0\rvert > z_{\alpha/2}$ (hoặc $\lvert T_0\rvert > t_{\alpha/2;\, df}$) |
| "tăng", "lớn hơn", "cao hơn" | $\theta > \theta_0$ | $z_\alpha$ hoặc $t_{\alpha;\, df}$ | $Z_0 > z_\alpha$ (hoặc $T_0 > t_{\alpha;\, df}$) |
| "giảm", "nhỏ hơn", "thấp hơn" | $\theta < \theta_0$ | $-z_\alpha$ hoặc $-t_{\alpha;\, df}$ | $Z_0 < -z_\alpha$ (hoặc $T_0 < -t_{\alpha;\, df}$) |$md_ch4$;

    -- ------------------------------------------------------------------------
    -- CHƯƠNG 5: BÀI TOÁN HỒI QUY TUYẾN TÍNH
    -- ------------------------------------------------------------------------
    v_ch5_desc text := 'Tổng hợp trọng tâm Chương 5 (HNUE): hệ số tương quan tuyến tính r(X,Y), mô hình hồi quy tuyến tính và phương pháp bình phương tối thiểu (OLS), ý nghĩa hệ số góc, hệ số xác định R^2 và bấm Casio trong 15 giây.';
    v_ch5_content text := $md_ch5$# Chương 5: Bài toán hồi quy tuyến tính

> **Trọng tâm ôn tập:** Tính và giải thích **hệ số tương quan $r(X, Y)$**, lập **phương trình hồi quy tuyến tính $\hat{y} = \hat{\beta}_0 + \hat{\beta}_1 x$**, hiểu **ý nghĩa hệ số góc $\hat{\beta}_1$**, **hệ số xác định $R^2$**, và thao tác **bấm máy tính Casio FX-580VN X / 570VN PLUS** chính xác trong vài giây.

---

## 1. Hệ số tương quan tuyến tính $r(X, Y)$

Cho $n$ cặp số liệu quan sát $(x_1, y_1), (x_2, y_2), \dots, (x_n, y_n)$. Đặt:
- $\bar{x} = \frac{1}{n}\sum_{i=1}^n x_i$, $\quad \bar{y} = \frac{1}{n}\sum_{i=1}^n y_i$, $\quad \overline{xy} = \frac{1}{n}\sum_{i=1}^n x_i y_i$.
- Độ lệch chuẩn mô tả (chia cho **$n$** theo ký hiệu bài giảng Chương 5):
  $$S(x) = \sqrt{\frac{1}{n}\sum_{i=1}^n x_i^2 - \bar{x}^2}, \qquad S(y) = \sqrt{\frac{1}{n}\sum_{i=1}^n y_i^2 - \bar{y}^2}$$

**Công thức hệ số tương quan tuyến tính (hay ký hiệu là $r$ hoặc $R$):**

$$r(X, Y) = \frac{\overline{xy} - \bar{x}\bar{y}}{S(x)\,S(y)} = \frac{\sum_{i=1}^n (x_i - \bar{x})(y_i - \bar{y})}{\sqrt{\sum_{i=1}^n (x_i - \bar{x})^2 \cdot \sum_{i=1}^n (y_i - \bar{y})^2}}$$

### Tính chất và cách đọc ý nghĩa $r(X, Y)$

- Luôn thỏa mãn **$-1 \le r(X, Y) \le 1$** và có tính đối xứng $r(X, Y) = r(Y, X)$.
- **$r > 0$ (gần $1$):** tương quan **đồng biến (thuận)** — khi $X$ tăng thì $Y$ có xu hướng tăng theo đường thẳng.
- **$r < 0$ (gần $-1$):** tương quan **nghịch biến (nghịch)** — khi $X$ tăng thì $Y$ có xu hướng giảm.
- **$r \approx 0$:** hai biến hầu như không có mối liên hệ **tuyến tính** (có thể độc lập hoặc liên hệ phi tuyến).
- Giá trị $\lvert r\rvert$ càng gần $1$, mức độ phụ thuộc tuyến tính càng chặt chẽ $\Rightarrow$ dùng $X$ dự đoán $Y$ càng chính xác.

---

## 2. Mô hình hồi quy tuyến tính & Phương pháp bình phương tối thiểu

### 2.1. Mô hình tổng thể

$$Y = \beta_0 + \beta_1 X + \varepsilon$$

- $X$: **biến độc lập** (biến giải thích / biến dự báo).
- $Y$: **biến phụ thuộc** (biến kết quả cần giải thích hoặc dự báo).
- $\varepsilon \sim \mathcal{N}(0; \sigma^2)$: sai số ngẫu nhiên (nhiễu). Mô hình có $3$ tham số chưa biết là $\beta_0, \beta_1, \sigma^2$.

### 2.2. Ước lượng bình phương tối thiểu (OLS)

Tìm đường thẳng $y = \hat{\beta}_0 + \hat{\beta}_1 x$ sao cho tổng bình phương các phần dư $\sum_{i=1}^n (y_i - \beta_0 - \beta_1 x_i)^2$ đạt **giá trị nhỏ nhất**:

$$\hat{\beta}_1 = \frac{\overline{xy} - \bar{x}\bar{y}}{S(x)^2} = \frac{\sum_{i=1}^n (x_i - \bar{x})(y_i - \bar{y})}{\sum_{i=1}^n (x_i - \bar{x})^2}, \qquad \hat{\beta}_0 = \bar{y} - \hat{\beta}_1 \bar{x}$$

**Phương trình đường hồi quy tuyến tính mẫu:**

$$\hat{y} = \hat{\beta}_0 + \hat{\beta}_1 x$$

> **Ý nghĩa của hệ số góc $\hat{\beta}_1$ (rất hay gặp trong câu hỏi trắc nghiệm):**
> - Khi $X$ tăng thêm **$1$ đơn vị**, giá trị trung bình của $Y$ thay đổi **$\hat{\beta}_1$ đơn vị**:
>   - Nếu $\hat{\beta}_1 > 0$: $Y$ **tăng** khoảng $\hat{\beta}_1$ đơn vị.
>   - Nếu $\hat{\beta}_1 < 0$: $Y$ **giảm** khoảng $\lvert\hat{\beta}_1\rvert$ đơn vị.
> - **Cảnh báo:** Cần xác định đúng chiều "hồi quy $Y$ theo $X$" — biến đứng sau chữ *"theo"* luôn là biến độc lập $X$!

---

## 3. Hệ số xác định $R^2$ và dự báo

- **Hệ số xác định ($R^2$):** đo tỉ lệ độ biến động của $Y$ được mô hình hồi quy tuyến tính giải thích thông qua $X$:
  $$R^2 = 1 - \frac{\sum_{i=1}^n (y_i - \hat{y}_i)^2}{\sum_{i=1}^n (y_i - \bar{y})^2} = \big[r(X, Y)\big]^2, \qquad 0 \le R^2 \le 1$$
  *(Ví dụ: $r = -0{,}9 \Rightarrow R^2 = 0{,}81$, nghĩa là $81\%$ sự biến thiên của $Y$ được giải thích bởi $X$ qua mô hình tuyến tính. $R^2$ càng gần $1$, mô hình càng phù hợp dữ liệu).*
- **Dự báo điểm & giải ngược:** Tại $X = x_0$, giá trị dự báo là $\hat{y}_0 = \hat{\beta}_0 + \hat{\beta}_1 x_0$. Ngược lại, khi biết mức $Y = y_0$ (ví dụ hiệu quả còn $80\%$ hoặc $0\%$), giải $\hat{\beta}_0 + \hat{\beta}_1 x = y_0$ để tìm $x$.
- **Khoảng ước lượng dự báo tại $X = X_0$ (độ tin cậy $1 - \alpha$, tra Student $df = n - 2$):**
  - Tổng bình phương phần dư và sai số chuẩn ước lượng:
    $$SSE = \sum_{i=1}^n (y_i - \hat{y}_i)^2, \qquad s_e = \sqrt{\frac{SSE}{n - 2}}, \qquad S_{xx} = \sum_{i=1}^n (x_i - \bar{x})^2 = n\,S(x)^2$$
  - **Khoảng tin cậy cho giá trị trung bình** của $Y$ tại $X_0$:
    $$\hat{y}_0 \mp t_{\alpha/2;\, n-2}\cdot s_e \sqrt{\frac{1}{n} + \frac{(X_0 - \bar{x})^2}{S_{xx}}}$$
  - **Khoảng dự báo cho một giá trị cá nhân** của $Y$ tại $X_0$ (rộng hơn do có thêm $1$ dưới căn):
    $$\hat{y}_0 \mp t_{\alpha/2;\, n-2}\cdot s_e \sqrt{1 + \frac{1}{n} + \frac{(X_0 - \bar{x})^2}{S_{xx}}}$$

---

## 4. Mẹo bấm máy tính Casio tìm nhanh $\hat{\beta}_0, \hat{\beta}_1, r$

- **Trên Casio FX-580VN X:**
  1. Bấm `MENU` $\rightarrow$ `6` (Thống kê) $\rightarrow$ `2` (`y = a + bx`).
  2. Nhập lần lượt cột `x` và cột `y` (nếu có cột `Freq` đang bật thì tắt đi hoặc để mặc định $1$), bấm `AC`.
  3. Bấm `OPTN` $\rightarrow$ `3` (`Tính toán HQ / Regression Calc`).
  4. Đọc trên màn hình: **`a`** là hệ số tự do $\hat{\beta}_0$, **`b`** là hệ số góc $\hat{\beta}_1$, **`r`** là hệ số tương quan $r(X, Y)$.
- **Trên Casio FX-570VN PLUS:**
  1. Bấm `MODE` $\rightarrow$ `3` (`STAT`) $\rightarrow$ `2` (`A + BX`).
  2. Nhập hai cột `X` và `Y`, bấm `AC`.
  3. Bấm `SHIFT` $\rightarrow$ `1` (`STAT`) $\rightarrow$ `5` (`Reg`).
  4. Bấm `1: A` ($\hat{\beta}_0$), `2: B` ($\hat{\beta}_1$), `3: r` ($r(X, Y)$).

> **Cạm bẫy ngược hệ số $a$ và $b$:** Trên Casio phương trình viết theo thứ tự $y = a + bx$, còn trong đề thi thường viết $y = \hat{\beta}_1 x + \hat{\beta}_0$. Luôn nhớ **hệ số đi với $x$ là `b` (hoặc `B`)**, còn **hằng số đứng một mình là `a` (hoặc `A`)**!

---

## 5. Ví dụ mẫu & Bảng tra cứu nhanh Chương 5

**Ví dụ:** Khảo sát $5$ người về tuổi ($X$: $35, 40, 45, 50, 55$) và thời gian làm việc ($Y$: $7; 7{,}5; 6{,}5; 5{,}5; 5$ giờ).
- $\bar{x} = 45$, $\quad \bar{y} = 6{,}3$, $\quad \overline{xy} = 277{,}5$.
- $S(x)^2 = 50 \Rightarrow S(x) \approx 7{,}071$; $\quad S(y)^2 = 0{,}86 \Rightarrow S(y) \approx 0{,}927$.
- Hệ số tương quan: $r = \frac{277{,}5 - 45 \cdot 6{,}3}{\sqrt{50 \cdot 0{,}86}} = \frac{-6}{\sqrt{43}} \approx -0{,}915$ *(tương quan nghịch chặt)*.
- Hệ số góc: $\hat{\beta}_1 = \frac{-6}{50} = -0{,}12$; $\quad \hat{\beta}_0 = 6{,}3 - (-0{,}12)\cdot 45 = 11{,}7$.
- Đường hồi quy: $\hat{y} = 11{,}7 - 0{,}12x$ $\Rightarrow$ tuổi tăng thêm $1$ năm thì thời gian làm việc giảm trung bình $0{,}12$ giờ.

| Đề bài hỏi | Công thức / Thao tác cần dùng | Lưu ý |
| :--- | :--- | :--- |
| Hệ số tương quan $r$ ($R$) | $r = \frac{\overline{xy} - \bar{x}\bar{y}}{S(x)S(y)}$ (trên Casio đọc `r`) | $-1 \le r \le 1$; kiểm tra nhanh bằng mắt xem $Y$ tăng hay giảm theo $X$ để loại ngay đáp án ngược dấu. |
| Phương trình hồi quy $Y$ theo $X$ | $\hat{y} = \hat{\beta}_0 + \hat{\beta}_1 x$ với $\hat{\beta}_1 = b$, $\hat{\beta}_0 = a$ | Hệ số gắn với $x$ là `b`, hệ số tự do là `a`. Đề nói "$Y$ theo $X$" thì nhập $X$ trước, $Y$ sau. |
| "$X$ tăng $1$ đơn vị thì $Y$ đổi thế nào?" | Đọc giá trị và dấu của hệ số góc $\hat{\beta}_1$ | $\hat{\beta}_1 > 0 \rightarrow$ tăng $\hat{\beta}_1$; $\hat{\beta}_1 < 0 \rightarrow$ giảm $\lvert\hat{\beta}_1\rvert$. |
| Hệ số xác định $R^2$ | $R^2 = r^2$ | Nằm trong $[0; 1]$; càng gần $1$ mô hình càng tốt. |
| Dự báo $Y$ tại $X = x_0$ / tìm $x$ từ $y_0$ | $\hat{y}_0 = \hat{\beta}_0 + \hat{\beta}_1 x_0$ | Thay đúng biến; dự báo khoảng dùng $s_e = \sqrt{\frac{SSE}{n-2}}$ và $t_{\alpha/2;\, n-2}$. |$md_ch5$;

BEGIN
    SELECT id INTO v_course_id
    FROM public.courses
    WHERE slug = 'thong-ke-xa-hoi-hoc-hnue'
    LIMIT 1;

    IF v_course_id IS NULL THEN
        RAISE EXCEPTION 'Course thong-ke-xa-hoi-hoc-hnue not found.';
    END IF;

    SELECT id INTO v_section_id
    FROM public.course_sections
    WHERE course_id = v_course_id
    ORDER BY sort_order ASC, created_at ASC
    LIMIT 1;

    IF v_section_id IS NULL THEN
        INSERT INTO public.course_sections (course_id, title, description, sort_order)
        VALUES (
            v_course_id,
            'Trắc nghiệm theo chương',
            'Hệ thống bài học lý thuyết và câu hỏi trắc nghiệm ôn tập môn Thống kê Xã hội học',
            1
        )
        RETURNING id INTO v_section_id;
    END IF;

    -- ========================================================================
    -- Upsert Chương 2 (existing ID: c4117f1d-1528-45d3-ae7b-d998060fd270)
    -- ========================================================================
    SELECT id INTO v_lesson_id
    FROM public.lessons
    WHERE id = 'c4117f1d-1528-45d3-ae7b-d998060fd270'
       OR (course_id = v_course_id AND type = 'theory' AND (title ILIKE '%Chương 2%' OR sort_order = 3))
    ORDER BY (id = 'c4117f1d-1528-45d3-ae7b-d998060fd270') DESC
    LIMIT 1;

    IF v_lesson_id IS NOT NULL THEN
        UPDATE public.lessons
        SET description = v_ch2_desc,
            icon = '📖',
            theory_content = v_ch2_content,
            is_published = true,
            updated_at = now()
        WHERE id = v_lesson_id;
    ELSE
        INSERT INTO public.lessons (
            id, course_id, section_id, type, title, description, icon,
            theory_content, question_count, sort_order, is_published
        )
        VALUES (
            'c4117f1d-1528-45d3-ae7b-d998060fd270',
            v_course_id,
            v_section_id,
            'theory',
            'Lý thuyết Chương 2. Mẫu ngẫu nhiên',
            v_ch2_desc,
            '📖',
            v_ch2_content,
            0,
            3,
            true
        );
    END IF;

    -- ========================================================================
    -- Upsert Chương 3 (existing ID: ddf2f400-2df1-413b-90c6-06676d4a6503)
    -- ========================================================================
    SELECT id INTO v_lesson_id
    FROM public.lessons
    WHERE id = 'ddf2f400-2df1-413b-90c6-06676d4a6503'
       OR (course_id = v_course_id AND type = 'theory' AND (title ILIKE '%Chương 3%' OR sort_order = 5))
    ORDER BY (id = 'ddf2f400-2df1-413b-90c6-06676d4a6503') DESC
    LIMIT 1;

    IF v_lesson_id IS NOT NULL THEN
        UPDATE public.lessons
        SET description = v_ch3_desc,
            icon = '📖',
            theory_content = v_ch3_content,
            is_published = true,
            updated_at = now()
        WHERE id = v_lesson_id;
    ELSE
        INSERT INTO public.lessons (
            id, course_id, section_id, type, title, description, icon,
            theory_content, question_count, sort_order, is_published
        )
        VALUES (
            'ddf2f400-2df1-413b-90c6-06676d4a6503',
            v_course_id,
            v_section_id,
            'theory',
            'Lý thuyết Chương 3. Khoảng ước lượng',
            v_ch3_desc,
            '📖',
            v_ch3_content,
            0,
            5,
            true
        );
    END IF;

    -- ========================================================================
    -- Upsert Chương 4 (existing ID: e1267275-9aba-4599-a20b-45d4f245489d)
    -- ========================================================================
    SELECT id INTO v_lesson_id
    FROM public.lessons
    WHERE id = 'e1267275-9aba-4599-a20b-45d4f245489d'
       OR (course_id = v_course_id AND type = 'theory' AND (title ILIKE '%Chương 4%' OR sort_order = 7))
    ORDER BY (id = 'e1267275-9aba-4599-a20b-45d4f245489d') DESC
    LIMIT 1;

    IF v_lesson_id IS NOT NULL THEN
        UPDATE public.lessons
        SET description = v_ch4_desc,
            icon = '📖',
            theory_content = v_ch4_content,
            is_published = true,
            updated_at = now()
        WHERE id = v_lesson_id;
    ELSE
        INSERT INTO public.lessons (
            id, course_id, section_id, type, title, description, icon,
            theory_content, question_count, sort_order, is_published
        )
        VALUES (
            'e1267275-9aba-4599-a20b-45d4f245489d',
            v_course_id,
            v_section_id,
            'theory',
            'Lý thuyết Chương 4. Kiểm định giả thuyết thống kê',
            v_ch4_desc,
            '📖',
            v_ch4_content,
            0,
            7,
            true
        );
    END IF;

    -- ========================================================================
    -- Upsert Chương 5 (existing ID: 60769bff-9f80-4c02-b519-b108f3e09bbf)
    -- ========================================================================
    SELECT id INTO v_lesson_id
    FROM public.lessons
    WHERE id = '60769bff-9f80-4c02-b519-b108f3e09bbf'
       OR (course_id = v_course_id AND type = 'theory' AND (title ILIKE '%Chương 5%' OR sort_order = 9))
    ORDER BY (id = '60769bff-9f80-4c02-b519-b108f3e09bbf') DESC
    LIMIT 1;

    IF v_lesson_id IS NOT NULL THEN
        UPDATE public.lessons
        SET description = v_ch5_desc,
            icon = '📖',
            theory_content = v_ch5_content,
            is_published = true,
            updated_at = now()
        WHERE id = v_lesson_id;
    ELSE
        INSERT INTO public.lessons (
            id, course_id, section_id, type, title, description, icon,
            theory_content, question_count, sort_order, is_published
        )
        VALUES (
            '60769bff-9f80-4c02-b519-b108f3e09bbf',
            v_course_id,
            v_section_id,
            'theory',
            'Lý thuyết Chương 5. Bài toán hồi quy tuyến tính',
            v_ch5_desc,
            '📖',
            v_ch5_content,
            0,
            9,
            true
        );
    END IF;

    RAISE NOTICE 'Updated theory lessons for Chapters 2, 3, 4, 5 of thong-ke-xa-hoi-hoc-hnue.';
END $migration$;
