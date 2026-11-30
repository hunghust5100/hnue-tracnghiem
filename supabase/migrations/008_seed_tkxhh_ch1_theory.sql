-- ============================================================================
-- Migration 008: Add Concise Theory & Formula Sheet before Chapter 1 Quiz
-- Course: Thống kê Xã hội học (thong-ke-xa-hoi-hoc-hnue)
-- Section: Trắc nghiệm theo chương
-- ============================================================================

DO $migration$
DECLARE
    v_course_id uuid;
    v_section_id uuid;
    v_theory_title text := 'Lý thuyết Chương 1: Xác suất cổ điển & Công thức Bernoulli';
    v_theory_desc text := 'Tóm tắt ngắn gọn khái niệm, quy tắc đếm, biến cố đối, biến cố độc lập và công thức Bernoulli để giải nhanh 23 câu trắc nghiệm Chương 1.';
    v_theory_content text := $md$
Tài liệu này tổng hợp ngắn gọn toàn bộ định nghĩa, công thức trọng tâm và mẹo nhận diện dạng bài để bạn giải nhanh bộ câu hỏi trắc nghiệm **Chương 1: Xác suất cổ điển**.

---

## 1. Không gian mẫu & Định nghĩa Xác suất cổ điển

- **Phép thử ngẫu nhiên:** Hành động/quan sát mà ta biết trước tập hợp các kết quả có thể xảy ra nhưng không biết chắc kết quả nào sẽ xuất hiện.
- **Không gian mẫu ($\Omega$):** Tập hợp tất cả các kết quả có thể xảy ra của phép thử. Số phần tử ký hiệu là $n(\Omega)$.
- **Biến cố ($A$):** Một tập con của $\Omega$ ($A \subset \Omega$). Số kết quả thuận lợi cho $A$ ký hiệu là $n(A)$.

### Công thức xác suất cổ điển

Khi các kết quả trong $\Omega$ đồng khả năng xảy ra:

$$
P(A) = \frac{n(A)}{n(\Omega)}
$$

**Tính chất cơ bản:**
- $0 \le P(A) \le 1$ với mọi biến cố $A$.
- Biến cố không thể: $P(\emptyset) = 0$; biến cố chắc chắn: $P(\Omega) = 1$.

### Các không gian mẫu hay gặp
- **Chọn ngẫu nhiên 1 phần tử** từ $N$ phần tử: $n(\Omega) = N$.
- **Gieo 1 con xúc xắc** cân đối, đồng chất: $\Omega = \{1; 2; 3; 4; 5; 6\} \Rightarrow n(\Omega) = 6$.
- **Gieo 2 con xúc xắc** (hoặc gieo 1 con 2 lần): các kết quả là cặp $(x; y)$ với $x, y \in \{1..6\} \Rightarrow n(\Omega) = 6 \times 6 = 36$.

> **Chú ý từ khóa dễ nhầm:**
> - *"Lớn hơn $k$"*: lấy $> k$ (VD: lớn hơn 4 trên xúc xắc là $\{5; 6\}$).
> - *"Không bé hơn $k$"* / *"ít nhất $k$"*: lấy $\ge k$ (VD: không bé hơn 3 là $\{3; 4; 5; 6\}$).
> - *"Không quá $k$"* / *"nhiều nhất $k$"*: lấy $\le k$ (VD: không quá 2 điểm là $0, 1, 2$).

---

## 2. Quy tắc đếm & Tổ hợp (chọn nhiều phần tử)

### Quy tắc cộng & Quy tắc nhân
- **Quy tắc cộng (từ khóa: *hoặc*):** Chia bài toán thành các trường hợp **xung khắc** (không trùng nhau), tổng số cách là $m_1 + m_2 + \dots$
  - *Ví dụ:* Lấy 2 quả cùng màu = (2 quả trắng) **hoặc** (2 quả đen) $\Rightarrow C_3^2 + C_2^2$.
- **Quy tắc nhân (từ khóa: *và*):** Chọn liên tiếp nhiều thành phần, tổng số cách là $m_1 \times m_2 \times \dots$
  - *Ví dụ:* Chọn 4 nam **và** 2 nữ $\Rightarrow C_6^4 \cdot C_4^2$.

### Công thức Tổ hợp

Số cách chọn đồng thời $k$ phần tử từ $n$ phần tử (không xét thứ tự):

$$
C_n^k = \frac{n!}{k!\,(n - k)!} \quad (0 \le k \le n)
$$

- **Giá trị đặc biệt:** $C_n^0 = C_n^n = 1$, $C_n^1 = n$, $C_n^k = C_n^{n-k}$.
- **Bấm máy Casio:** Nhập `n` $\rightarrow$ `SHIFT` + `÷` (`nCr`) $\rightarrow$ `k` $\rightarrow$ `=`.

### Dạng chọn nhiều nhóm (phân bố siêu bội)

Một tập gồm $a$ phần tử loại 1 và $b$ phần tử loại 2 (tổng $N = a + b$). Lấy ngẫu nhiên đồng thời $m$ phần tử. Xác suất để lấy được đúng $k$ phần tử loại 1 và $m - k$ phần tử loại 2:

$$
P = \frac{C_a^k \cdot C_b^{m - k}}{C_{a + b}^m}
$$

---

## 3. Biến cố đối — Mẹo giải nhanh bài toán "Ít nhất"

Biến cố đối của $A$, ký hiệu $\overline{A}$, là biến cố *"không xảy ra $A$"*:

$$
P(A) = 1 - P(\overline{A})
$$

**Khi nào nên dùng biến cố đối?**
- Khi biến cố cần tính có nhiều trường hợp nhưng biến cố đối chỉ có 1–2 trường hợp:
  - *"Có ít nhất 1 người đạt"* $\longleftrightarrow$ đối là *"Không ai đạt"*.
  - *"Chọn được ít nhất 2 nữ"* $\longleftrightarrow$ đối là *"Chọn được 0 nữ hoặc 1 nữ"*.

---

## 4. Biến cố xung khắc & Biến cố độc lập

### Hai biến cố xung khắc ($A \cap B = \emptyset$)
$A$ và $B$ không thể đồng thời xảy ra trong cùng một phép thử:

$$
P(A \cup B) = P(A) + P(B)
$$

### Hai biến cố độc lập
Việc xảy ra hay không xảy ra của $A$ không ảnh hưởng đến xác suất của $B$. Điều kiện cần và đủ để $A$ và $B$ độc lập:

$$
P(A \cap B) = P(A) \cdot P(B)
$$

> Nếu $A$ và $B$ độc lập thì các cặp $(A, \overline{B})$, $(\overline{A}, B)$, $(\overline{A}, \overline{B})$ cũng độc lập.

### Bộ 4 công thức hay gặp cho 2 đối tượng hoạt động độc lập
Gọi $P(A) = p_1$, $P(B) = p_2$; suy ra $P(\overline{A}) = 1 - p_1$, $P(\overline{B}) = 1 - p_2$:

| Biến cố cần tính | Công thức tính nhanh |
| :--- | :--- |
| Cả hai cùng đạt ($A \cap B$) | $P(A) \cdot P(B)$ |
| Không ai đạt ($\overline{A} \cap \overline{B}$) | $P(\overline{A}) \cdot P(\overline{B})$ |
| Có đúng 1 người đạt | $P(A) \cdot P(\overline{B}) + P(\overline{A}) \cdot P(B)$ |
| Có ít nhất 1 người đạt | $1 - P(\overline{A}) \cdot P(\overline{B})$ |

---

## 5. Công thức Bernoulli (Dãy $n$ phép thử độc lập)

### Điều kiện nhận diện
1. Thực hiện $n$ phép thử **độc lập** và giống nhau (VD: làm 10 câu trắc nghiệm độc lập, chọn 5 sinh viên ngẫu nhiên từ tập rất lớn).
2. Trong mỗi phép thử, biến cố $A$ xảy ra với xác suất không đổi $p$, và không xảy ra với xác suất $q = 1 - p$.

### Công thức tổng quát
Xác suất để biến cố $A$ xảy ra **đúng $k$ lần** trong $n$ phép thử ($0 \le k \le n$):

$$
P_n(k) = C_n^k \cdot p^k \cdot q^{n - k} = C_n^k \cdot p^k \cdot (1 - p)^{n - k}
$$

### Các biến thể hay gặp trong trắc nghiệm Chương 1
- **Trả lời sai đúng $m$ câu trong $n$ câu:** quy về trả lời đúng $k = n - m$ câu rồi áp dụng $P_n(n - m)$.
- **Đúng toàn bộ $n$ câu ($k = n$):** $P_n(n) = C_n^n \cdot p^n \cdot q^0 = p^n$.
- **Đúng ít nhất $k_0$ câu ($X \ge k_0$):** cộng các trường hợp từ $k_0$ đến $n$:
  $$P(X \ge k_0) = P_n(k_0) + P_n(k_0 + 1) + \dots + P_n(n)$$
- **Đúng không quá $k_0$ câu ($X \le k_0$):** cộng các trường hợp từ $0$ đến $k_0$:
  $$P(X \le k_0) = P_n(0) + P_n(1) + \dots + P_n(k_0)$$

---

## 6. Bảng tra nhanh: Đọc đề $\rightarrow$ Chọn công thức

| Dấu hiệu trong đề bài | Công thức / Hướng giải |
| :--- | :--- |
| Chọn 1 vật, gieo 1–2 xúc xắc | Đếm $n(\Omega)$ và $n(A)$, dùng $P(A) = \dfrac{n(A)}{n(\Omega)}$ |
| Lấy đồng thời nhiều vật (không hoàn lại) | Dùng tổ hợp $C_n^k$; chia trường hợp dùng $+$, chọn nhiều nhóm dùng $\times$ |
| Hỏi *"ít nhất 1..."*, *"ít nhất 2..."* | Tính biến cố đối $\overline{A}$ rồi lấy $1 - P(\overline{A})$ |
| Hai người/hai lần độc lập, biết $P(A), P(B)$ | Dùng quy tắc nhân $P(A \cap B) = P(A) \cdot P(B)$ |
| Lặp lại $n$ phép thử độc lập cùng xác suất $p$ | Dùng công thức Bernoulli $P_n(k) = C_n^k \cdot p^k \cdot (1 - p)^{n - k}$ |
$md$;
BEGIN
    SELECT id INTO v_course_id
    FROM public.courses
    WHERE slug = 'thong-ke-xa-hoi-hoc-hnue'
    LIMIT 1;

    IF v_course_id IS NULL THEN
        RAISE EXCEPTION 'Không tìm thấy khóa học thong-ke-xa-hoi-hoc-hnue.';
    END IF;

    SELECT id INTO v_section_id
    FROM public.course_sections
    WHERE course_id = v_course_id
    ORDER BY sort_order ASC, created_at ASC
    LIMIT 1;

    IF v_section_id IS NULL THEN
        INSERT INTO public.course_sections (course_id, title, description, sort_order)
        VALUES (v_course_id, 'Trắc nghiệm theo chương', '', 1)
        RETURNING id INTO v_section_id;
    END IF;

    -- Shift existing Chapter 1 quiz (and any subsequent lessons) down if Chapter 1 quiz is still at sort_order = 1
    UPDATE public.lessons
    SET sort_order = 2
    WHERE course_id = v_course_id
      AND section_id = v_section_id
      AND type = 'quiz'
      AND title = 'Chương 1: Xác suất cổ điển'
      AND sort_order <= 1;

    -- Idempotent upsert of Chapter 1 theory reading at sort_order = 1
    IF EXISTS (
        SELECT 1
        FROM public.lessons
        WHERE course_id = v_course_id
          AND section_id = v_section_id
          AND type = 'theory'
          AND title = v_theory_title
    ) THEN
        UPDATE public.lessons
        SET description = v_theory_desc,
            theory_content = v_theory_content,
            sort_order = 1,
            is_published = true
        WHERE course_id = v_course_id
          AND section_id = v_section_id
          AND type = 'theory'
          AND title = v_theory_title;
    ELSE
        INSERT INTO public.lessons (
            course_id,
            section_id,
            type,
            title,
            description,
            icon,
            theory_content,
            question_count,
            sort_order,
            is_published
        ) VALUES (
            v_course_id,
            v_section_id,
            'theory',
            v_theory_title,
            v_theory_desc,
            '',
            v_theory_content,
            0,
            1,
            true
        );
    END IF;
END $migration$;
