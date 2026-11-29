-- ============================================================================
-- Seed Course: Tư tưởng Hồ Chí Minh (HUST - ĐHBKHN)
-- Nguồn: TTHCM.NKH.docx — Hệ thống vấn đề ôn tập kỳ 2025.1 (Chương 2 -> Chương 6)
-- Chạy trong Supabase SQL Editor (Project: sialanjahpdhsvvpzdxy)
-- An toàn chạy lại nhiều lần (idempotent theo slug 'tu-tuong-ho-chi-minh-hust')
-- ============================================================================

DO $$
DECLARE
    v_course_id uuid;
    v_section_id uuid;
BEGIN
    -- 1. Tạo hoặc cập nhật khóa học Tư tưởng Hồ Chí Minh thuộc trường HUST
    INSERT INTO public.courses (
        slug,
        title,
        school,
        description,
        icon,
        accent_color,
        price_points,
        free_trial_limit,
        is_published,
        sort_order
    )
    VALUES (
        'tu-tuong-ho-chi-minh-hust',
        'Tư tưởng Hồ Chí Minh',
        'HUST',
        'Hệ thống vấn đề ôn tập cuối kỳ Tư tưởng Hồ Chí Minh (ĐHBKHN - HUST), tổng hợp trọng tâm lý thuyết từ Chương 2 đến Chương 6 kèm câu hỏi tham khảo và gợi ý vận dụng thực tiễn cho sinh viên.',
        '',
        '#b45309',
        0,
        0,
        true,
        5
    )
    ON CONFLICT (slug) DO UPDATE SET
        title = EXCLUDED.title,
        school = EXCLUDED.school,
        description = EXCLUDED.description,
        accent_color = EXCLUDED.accent_color,
        is_published = EXCLUDED.is_published
    RETURNING id INTO v_course_id;

    -- 2. Tạo hoặc lấy phần (section) hệ thống vấn đề ôn tập
    SELECT id INTO v_section_id
    FROM public.course_sections
    WHERE course_id = v_course_id
      AND title = 'Hệ thống vấn đề ôn tập cuối kỳ (Kỳ 2025.1)'
    LIMIT 1;

    IF v_section_id IS NULL THEN
        INSERT INTO public.course_sections (course_id, title, description, sort_order)
        VALUES (
            v_course_id,
            'Hệ thống vấn đề ôn tập cuối kỳ (Kỳ 2025.1)',
            'Tổng hợp trọng tâm lý thuyết từ Chương 2 đến Chương 6 kèm câu hỏi tham khảo và gợi ý liên hệ vận dụng dành cho sinh viên ĐHBKHN.',
            1
        )
        RETURNING id INTO v_section_id;
    END IF;

    -- Xóa các bài đọc cũ thuộc section này nếu chạy lại script để tránh trùng lặp
    DELETE FROM public.lessons
    WHERE course_id = v_course_id
      AND section_id = v_section_id
      AND type = 'theory';

    -- 3. Chèn 5 bài đọc lý thuyết tương ứng Chương 2 -> Chương 6
    INSERT INTO public.lessons (
        course_id, section_id, type, title, description, icon, theory_content, question_count, sort_order, is_published
    ) VALUES
    (
        v_course_id,
        v_section_id,
        'theory',
        'Chương 2: Cơ sở thực tiễn & Quá trình hình thành, phát triển tư tưởng Hồ Chí Minh',
        'Thực tiễn Việt Nam & thế giới cuối thế kỷ XIX đầu XX, 5 giai đoạn phát triển (trọng tâm 1911–1920 & 1920–1930) và ý nghĩa thành lập ĐCSVN.',
        '',
        $md$## A. Cơ sở thực tiễn

> **Câu hỏi tham khảo (4 điểm):** Phân tích cơ sở thực tiễn xã hội Việt Nam... ảnh hưởng đến sự hình thành Tư tưởng Hồ Chí Minh?

### 1. Thực tiễn Việt Nam cuối thế kỷ XIX – đầu thế kỷ XX

- **Năm 1858**, đế quốc Pháp bắt đầu tiến hành xâm lược Việt Nam. Từ năm 1858 đến cuối thế kỷ XIX, các phong trào đấu tranh chống Pháp diễn ra rầm rộ.
- **Các phong trào yêu nước chống thực dân Pháp đi theo nhiều khuynh hướng khác nhau:**
  - *Theo khuynh hướng tư tưởng phong kiến:* Tôn Thất Thuyết, vua Hàm Nghi với chiếu Cần Vương; khởi nghĩa Trương Định, Nguyễn Trung Trực ở Nam Bộ.
  - *Theo khuynh hướng dân chủ tư sản:* Phong trào Đông Du, phong trào Duy Tân.
- **Kết quả:** Các phong trào cách mạng bị đàn áp và cuối cùng thất bại. Việt Nam rơi vào **khủng hoảng về đường lối cứu nước**.
- **Đánh giá:** Những người đứng đầu các cuộc khởi nghĩa, các phong trào chưa tìm được con đường cứu nước phản ánh đúng nhu cầu phát triển của xã hội Việt Nam. Tuy thất bại nhưng đã góp phần cổ vũ mạnh mẽ phong trào yêu nước của nhân dân, đặc biệt góp phần thúc đẩy những nhà yêu nước, nhất là lớp thanh niên trí thức tiên tiến chọn lựa một con đường mới, một giải pháp cứu nước, giải phóng dân tộc theo xu thế của thời đại.
- **Yêu cầu cấp thiết của lịch sử:** Tìm ra một con đường mới, một giải pháp cứu nước, giải phóng dân tộc theo xu thế của thời đại.
- **Nhân tố đáp ứng yêu cầu lịch sử:** Sự xuất hiện của Hồ Chí Minh và con đường cách mạng vô sản.
- Sự ra đời của giai cấp công nhân + phong trào công nhân + sự truyền bá chủ nghĩa Mác – Lênin dẫn tới **sự ra đời của Đảng Cộng sản Việt Nam**, chấm dứt khủng hoảng về đường lối cứu nước.

### 2. Thực tiễn thế giới cuối thế kỷ XIX – đầu thế kỷ XX

- **Sự phát triển của chủ nghĩa tư bản (CNTB):**
  - Vào cuối thế kỷ XIX, đầu thế kỷ XX, chủ nghĩa tư bản trên thế giới đã phát triển từ giai đoạn tự do cạnh tranh sang giai đoạn độc quyền (giai đoạn đế quốc chủ nghĩa).
  - Nền kinh tế hàng hóa phát triển mạnh, đặt ra yêu cầu bức thiết về thị trường. Đó chính là nguyên nhân sâu xa dẫn tới những cuộc chiến tranh xâm lược các quốc gia phong kiến phương Đông, biến các quốc gia này thành thị trường tiêu thụ sản phẩm hàng hóa, mua bán nguyên vật liệu, khai thác sức lao động và xuất khẩu tư bản của các nước đế quốc.
  - Một số nước đế quốc như Anh, Pháp, Mỹ, Tây Ban Nha, Ý, Đức, Nga, Nhật Bản, Bỉ, Bồ Đào Nha, Hà Lan... đã chi phối toàn bộ tình hình thế giới.
- **Cách mạng Tháng Mười Nga (1917):**
  - Đầu thế kỷ XX, V.I. Lênin (1870 – 1924) đã bảo vệ và phát triển học thuyết Mác, đưa ra lý luận về đảng vô sản kiểu mới của giai cấp công nhân, về cách mạng vô sản trong điều kiện chủ nghĩa đế quốc; về nhiệm vụ kinh tế và chính trị trong xây dựng chủ nghĩa xã hội... Sự phát triển của chủ nghĩa Mác – Lênin đã thúc đẩy phong trào cách mạng thế giới phát triển.
  - **Cách mạng Tháng Mười Nga năm 1917** thành công là thắng lợi đầu tiên của chủ nghĩa Mác – Lênin ở một nước lớn rộng một phần sáu thế giới, đánh đổ giai cấp tư sản và giai cấp địa chủ phong kiến, lập nên một xã hội mới – xã hội chủ nghĩa.
- **Quốc tế Cộng sản ra đời (tháng 3/1919):**
  - Tháng 3/1919, Quốc tế Cộng sản – trung tâm lãnh đạo phong trào cách mạng thế giới – được thành lập, thúc đẩy sự ra đời các đảng cộng sản và dẫn đến cao trào cách mạng thế giới (1919 – 1923).
  - Tháng 7/1920, V.I. Lênin gửi tới các Đảng Cộng sản *Sơ thảo lần thứ nhất những luận cương về vấn đề dân tộc và vấn đề thuộc địa*. Tại Pháp, Nguyễn Ái Quốc được đọc và tìm thấy ở bản Luận cương của Lênin con đường cứu nước, giải phóng dân tộc Việt Nam.

### Mốc thời gian cần nhớ

| Thời gian | Sự kiện tiêu biểu |
| :--- | :--- |
| **1911** | Hồ Chí Minh đến Pháp |
| **1917** | Cách mạng Tháng Mười Nga thắng lợi |
| **2/3/1919** | Quốc tế Cộng sản ra đời |
| **1919** | Hồ Chí Minh tham gia Đảng Xã hội Pháp |
| **1919** | Hồ Chí Minh gửi *Bản yêu sách của nhân dân An Nam* |

---

## B. Quá trình hình thành và phát triển tư tưởng Hồ Chí Minh

### 5 giai đoạn (ôn kỹ giai đoạn 2 và giai đoạn 3)

1. **Giai đoạn 1 (1890 – 1911):** Hình thành tư tưởng yêu nước và chí hướng cứu nước.
2. **Giai đoạn 2 (1911 – 1920) *(Trọng tâm)*:** Hình thành tư tưởng cứu nước, giải phóng dân tộc theo con đường cách mạng vô sản.
3. **Giai đoạn 3 (1921 – 1930) *(Trọng tâm)*:** Quá trình hình thành những nội dung cơ bản của tư tưởng Hồ Chí Minh về cách mạng Việt Nam.
4. **Giai đoạn 4 (1930 – 1941):** Quá trình Hồ Chí Minh vượt qua thử thách, giữ vững đường lối, phương pháp cách mạng đúng đắn, sáng tạo.
5. **Giai đoạn 5 (1941 – 1969):** Tư tưởng Hồ Chí Minh tiếp tục phát triển, soi đường cho sự nghiệp cách mạng của Đảng và nhân dân Việt Nam.

> **Câu hỏi tham khảo:** Vì sao thời kỳ 1911–1920 là thời kỳ...? Thời kỳ hình thành về cơ bản tư tưởng cách mạng Việt Nam là thời kỳ nào (2 thời kỳ)? Hãy phân tích?

### 1. Giai đoạn 1911 – 1920: Tìm thấy con đường cứu nước, giải phóng dân tộc

- **Từ năm 1911 – 1917:** Người đi nhiều nơi (Á, Âu, Phi, Mỹ), đến nhiều nước (Pháp, Anh, Mỹ,...) để nghiên cứu lý luận và khảo sát thực tiễn. Từ đó hình thành ở Người một nhận thức mới về **"bạn"** và **"thù"** của cách mạng Việt Nam.
- **Năm 1919:** Người gửi bản *"Yêu sách của nhân dân An Nam"* đến Hội nghị Véc-xai để đòi quyền dân tộc nhưng bị từ chối. Từ đó, Nguyễn Ái Quốc có nhận thức sâu sắc về quyền tự do dân chủ, đặc biệt là tinh thần tự lực, tự cường.
- **Năm 1920:** Người đọc bản *Sơ thảo lần thứ nhất những luận cương về vấn đề dân tộc và vấn đề thuộc địa* của Lênin, tìm ra con đường cách mạng vô sản. Sau đó, Người tham gia bỏ phiếu và gia nhập Đảng Cộng sản Pháp, đánh dấu bước chuyển từ **chủ nghĩa yêu nước** đến với **chủ nghĩa Mác – Lênin**.
- Từ chủ nghĩa dân tộc đến với chủ nghĩa Mác – Lênin, từ một người yêu nước tiến tới một người cộng sản quốc tế (tham dự Đại hội Tua, bỏ phiếu tán thành Quốc tế Cộng sản, sáng lập Đảng Cộng sản Pháp).
- **Bước ngoặt chuyển biến về tư tưởng cứu nước của Hồ Chí Minh:** Sự kết hợp chặt chẽ giữa chủ nghĩa yêu nước với lập trường cách mạng vô sản.

### 2. Giai đoạn 1920 – 1930: Hình thành cơ bản tư tưởng về cách mạng Việt Nam

- Trong quá trình hoạt động ở Pháp, Liên Xô, Trung Quốc, Nguyễn Ái Quốc đã viết nhiều bài báo, tác phẩm (*Bản án chế độ thực dân Pháp*, báo *Thanh niên*, *Đường Kách mệnh*,...), từng bước hình thành tư tưởng Hồ Chí Minh về: vấn đề dân tộc, thuộc địa; phương hướng của cách mạng giải phóng dân tộc; đường lối, phương pháp cách mạng...
- **Các hoạt động thực tiễn chuẩn bị cho sự thành lập ĐCSVN:** truyền bá chủ nghĩa Mác – Lênin, sáng lập Hội Việt Nam Cách mạng Thanh niên, ra báo *Thanh niên*.
- **Năm 1930:** Người triệu tập và chủ trì Hội nghị thành lập Đảng, soạn thảo *Chính cương vắn tắt*, *Sách lược vắn tắt*, được hội nghị thông qua và trở thành **Cương lĩnh chính trị đầu tiên**, đánh dấu sự hình thành cơ bản tư tưởng Hồ Chí Minh về cách mạng Việt Nam (xác định mục tiêu cách mạng, lực lượng lãnh đạo cách mạng, lực lượng tiến hành cách mạng, phương pháp cách mạng...).

### Ý nghĩa của sự thành lập ĐCSVN và Cương lĩnh chính trị đầu tiên

**Ý nghĩa của sự thành lập Đảng Cộng sản Việt Nam:**
- Giải quyết triệt để sự bế tắc về đường lối cứu nước và giai cấp lãnh đạo của các phong trào yêu nước đầu thế kỷ XX.
- Đánh dấu sự trưởng thành của giai cấp công nhân Việt Nam, chứng minh họ đủ bản lĩnh và năng lực để lãnh đạo cách mạng.
- Đảng ra đời là sản phẩm của sự kết hợp chủ nghĩa Mác – Lênin với phong trào công nhân và phong trào yêu nước Việt Nam.
- Nhờ có đường lối đúng đắn, Đảng vừa ra đời đã nhanh chóng tập hợp được lực lượng rộng lớn của toàn dân tộc.

**Ý nghĩa của Cương lĩnh chính trị đầu tiên của Đảng:**
- Chỉ rõ mục tiêu chiến lược cốt lõi là làm tư sản dân quyền cách mạng và thổ địa cách mạng để tiến tới xã hội cộng sản.
- Đặt nhiệm vụ giải phóng dân tộc lên hàng đầu, khẳng định độc lập dân tộc gắn liền với chủ nghĩa xã hội.
- Xác định công – nông là lực lượng nòng cốt; đoàn kết rộng rãi các giai cấp, tầng lớp yêu nước khác.
- Trở thành ngọn cờ tập hợp, thống nhất các tổ chức cộng sản, các lực lượng cách mạng và toàn thể dân tộc.$md$,
        0,
        1,
        true
    ),
    (
        v_course_id,
        v_section_id,
        'theory',
        'Chương 3: Tư tưởng Hồ Chí Minh về Độc lập dân tộc',
        '4 tiêu chí cốt lõi về Độc lập dân tộc (ôn kỹ phần A), phân tích sâu quyền thiêng liêng bất khả xâm phạm và gợi ý vận dụng trách nhiệm sinh viên.',
        '',
        $md$## Quan điểm của Hồ Chí Minh về Độc lập dân tộc (Ôn kỹ phần A)

> **Câu hỏi tham khảo:**
> - Phân tích nội dung quan điểm của Hồ Chí Minh về Độc lập dân tộc và vận dụng *(hỏi cả câu 6 điểm)*.
> - Hồ Chí Minh hiểu Độc lập dân tộc là quyền thiêng liêng, bất khả xâm phạm và gắn với thống nhất chủ quyền quốc gia dân tộc như thế nào? *(4 điểm – hỏi ý nhỏ)*.

### 1. Bốn tiêu chí cốt lõi về Độc lập dân tộc

- **Tiêu chí 1 – Độc lập dân tộc là quyền thiêng liêng, bất khả xâm phạm của các dân tộc:** Người tiếp cận tư tưởng này từ quyền con người, được khẳng định trong *Tuyên ngôn Độc lập* của Mỹ (1776) và *Tuyên ngôn Nhân quyền và Dân quyền* của Pháp (1791), từ đó nâng cao thành quyền dân tộc cơ bản.
- **Tiêu chí 2 – Độc lập dân tộc phải gắn liền với tự do, cơm no áo ấm và hạnh phúc của nhân dân:** Người khẳng định: nếu dân không có cơm ăn, áo mặc, không được hưởng hạnh phúc, thì độc lập không có ý nghĩa. Do đó, ngay sau Cách mạng Tháng Tám năm 1945, Người yêu cầu Chính phủ thực hiện các nhiệm vụ nhằm đảm bảo đời sống nhân dân.
- **Tiêu chí 3 – Độc lập dân tộc là nền độc lập thực sự, hoàn toàn, triệt để, gắn với hòa bình:** Độc lập dân tộc phải là độc lập thật sự, toàn diện, bao gồm chính trị, kinh tế, quân sự, ngoại giao.
- **Tiêu chí 4 – Độc lập dân tộc gắn với sự toàn vẹn lãnh thổ, thống nhất quốc gia dân tộc:** Bởi nếu đất nước bị chia cắt, nền độc lập sẽ không vẹn toàn và luôn bị đe dọa.

> **Lưu ý khi làm bài thi:** Mỗi tiêu chí đưa ra 2–3 dẫn chứng để phân tích; cần phân tích đồng đều, không quá chú trọng riêng một tiêu chí nào.

---

### 2. Phân tích sâu: Độc lập, tự do là quyền thiêng liêng, bất khả xâm phạm của tất cả các dân tộc (Câu nhỏ 4 điểm)

**Cơ sở lý luận và thực tiễn:**

- **Hồ Chí Minh tiếp thu tinh thần từ *Tuyên ngôn Độc lập* của Mỹ (1776) và *Tuyên ngôn Nhân quyền và Dân quyền* của Pháp (1789):** Hai bản tuyên ngôn đều khẳng định các quyền cơ bản của một quốc gia, dân tộc.
- **Hồ Chí Minh kế thừa quan điểm của chủ nghĩa Mác – Lênin:** Nhấn mạnh quyền tự quyết dân tộc; độc lập dân tộc là điều kiện tiên quyết để tiến lên chủ nghĩa xã hội.
- **Hồ Chí Minh có quan điểm nhân văn sâu sắc:** Nhìn nhận độc lập, tự do không chỉ là mục tiêu chính trị mà còn là giá trị cơ bản, thể hiện khát vọng tự do của con người nói chung.
- **Hồ Chí Minh nhìn nhận từ phong trào giải phóng dân tộc thế giới:** Người nhận thấy các dân tộc bị áp bức đều có khát vọng độc lập, tự do. Độc lập không chỉ là quyền, mà là điều kiện sống còn để một quốc gia, dân tộc tồn tại và phát triển.
- **Hồ Chí Minh nhìn nhận từ lịch sử dân tộc và cách mạng Việt Nam:**
  - Trải qua hơn 80 năm bị thực dân, đế quốc đô hộ, nhân dân Việt Nam thấu hiểu được giá trị của độc lập, tự do. Người hiểu rằng: chỉ khi giành được độc lập dân tộc thì người dân mới có thể sống tự do, hạnh phúc.
  - Nhờ kiên định mục tiêu độc lập – tự do, cách mạng Việt Nam đã giành được những thắng lợi lớn như Cách mạng Tháng Tám, kháng chiến chống Pháp, chống Mỹ... Điều này khẳng định giá trị và sức sống của tư tưởng Hồ Chí Minh.

---

## Vận dụng tham khảo: Trách nhiệm của sinh viên trong việc bảo vệ độc lập dân tộc

- **Học tập và làm chủ khoa học – công nghệ:** Sinh viên cần ra sức học tập, nghiên cứu khoa học để tiếp thu tri thức và công nghệ hiện đại. Việc tự nâng cao năng lực bản thân không chỉ giúp lập thân, lập nghiệp mà còn góp phần xây dựng nền kinh tế tự chủ, tạo tiền đề vật chất và nội lực vững chắc để giữ vững độc lập quốc gia.
- **Bản lĩnh chính trị trong kỷ nguyên số:** Sinh viên phải luôn tỉnh táo trước các thông tin sai lệch, xuyên tạc của các thế lực thù địch. Cần có tư duy phản biện khi dùng mạng xã hội, tích cực bảo vệ nền tảng tư tưởng, giữ gìn bản sắc văn hóa và tuyệt đối không tham gia các hoạt động gây mất ổn định an ninh.
- **Quốc phòng toàn dân và hoạt động cộng đồng:** Sinh viên cần hoàn thành tốt chương trình giáo dục quốc phòng, tích cực rèn luyện thân thể và sẵn sàng lên đường làm nghĩa vụ bảo vệ Tổ quốc. Đồng thời, việc tham gia các hoạt động tình nguyện vì cộng đồng sẽ giúp gắn kết khối đại đoàn kết toàn dân, củng cố sức mạnh nền quốc phòng toàn dân.$md$,
        0,
        2,
        true
    ),
    (
        v_course_id,
        v_section_id,
        'theory',
        'Chương 4: Nguyên tắc hoạt động của Đảng & Tư tưởng về Nhà nước',
        'Nền tảng chủ nghĩa Mác – Lênin, tự phê bình và phê bình, thường xuyên tự chỉnh đốn; Nhà nước dân chủ và Nhà nước trong sạch, vững mạnh.',
        '',
        $md$## A. Những vấn đề nguyên tắc trong hoạt động của Đảng

### 1. Đảng lấy chủ nghĩa Mác – Lênin làm nền tảng tư tưởng và kim chỉ nam cho hành động

- **Tầm quan trọng của nền tảng tư tưởng lý luận đối với Đảng:** Nhờ kiên định nền tảng tư tưởng, Đảng đã lãnh đạo nhân dân giành thắng lợi trong Cách mạng Tháng Tám (1945), hai cuộc kháng chiến chống Pháp – Mỹ, cũng như chèo lái con thuyền đất nước tiến hành công cuộc đổi mới thành công từ năm 1986, mang lại những thành tựu to lớn cho sự phát triển của quốc gia.
- **Lý do Hồ Chí Minh xác định chủ nghĩa Mác – Lênin là nền tảng tư tưởng của Đảng:** Trong tác phẩm kinh điển *Đường Kách mệnh* (1927), Chủ tịch Hồ Chí Minh khẳng định rõ:
  > *"Đảng muốn vững thì phải có chủ nghĩa làm cốt, trong đảng ai cũng phải hiểu, ai cũng phải theo chủ nghĩa ấy. Đảng mà không có chủ nghĩa cũng như người không có trí khôn, tàu không có bàn chỉ nam."*
- **Yêu cầu đối với cơ quan, tổ chức Đảng và Nhà nước:**
  - Nắm vững chủ nghĩa duy vật biện chứng (CNDVBC) và chủ nghĩa duy vật lịch sử (CNDVLS), căn cứ vào thực tiễn để xây dựng quan điểm, đường lối, chính sách, pháp luật; vận dụng sáng tạo, không máy móc, giáo điều.
  - Phải tìm giải pháp, biện pháp thực hiện, có quyết tâm.
  - Phải tổng kết kinh nghiệm của Đảng, của các Đảng anh em, tổng kết thực tiễn để rút ra bài học thành công và chưa thành công.
  - Phải tổ chức việc học tập, bồi dưỡng lý luận cho cán bộ, đảng viên, đồng thời tuyên truyền, vận động quần chúng thực hiện đường lối chính sách.
- **Yêu cầu đối với cán bộ, đảng viên:**
  - Học – hiểu lý luận, gắn với thực tiễn, chống lại các biểu hiện giáo điều, lý luận suông, kém lý luận, coi thường lý luận.
  - Phải tin tưởng, nhất trí, bảo vệ quan điểm, đường lối của Đảng, Nhà nước và quyết tâm thực hiện, giữ vững kỷ luật Đảng và kỷ luật cơ quan, đoàn thể.
  - Phải lấy hiệu quả công tác, hoàn thành nhiệm vụ làm thước đo sự hiểu và vận dụng chủ nghĩa Mác – Lênin.
  - Phải coi việc thường xuyên học tập lý luận là nhiệm vụ và tiêu chuẩn của đảng viên.
  - Phải sống với nhau có tình có nghĩa.

> **Câu hỏi tham khảo vận dụng:** Liên hệ với quá trình giáo dục chủ nghĩa Mác – Lênin trong trường Đại học (ĐHBKHN) đối với sinh viên.

- **Tư duy hệ thống và giải quyết bài toán kỹ thuật:** Thay vì học vẹt, sinh viên tiếp cận chủ nghĩa Mác – Lênin như một hệ thống logic. Tư duy duy vật biện chứng giúp nhìn nhận các bài toán công nghệ trong mối liên hệ tổng thể, hỗ trợ phân tích hệ thống và debug (sửa lỗi) dựa trên quy luật nguyên nhân – kết quả thực tế thay vì cảm tính.
- **Quy luật tích lũy và tư duy kinh tế sản phẩm:** Quy luật *"lượng đổi – chất đổi"* phản ánh chính xác quá trình tích lũy kiến thức, dòng lệnh và thử nghiệm trước khi đạt đột phá công nghệ. Kinh tế chính trị cung cấp tư duy về giá trị lao động và quy luật thị trường, giúp tối ưu bài toán chi phí khi làm sản phẩm hoặc khởi nghiệp.
- **Sứ mệnh của nguồn nhân lực kỹ thuật cao:** Chủ nghĩa xã hội khoa học định vị rõ sinh viên kỹ thuật chính là lực lượng sản xuất chất lượng cao cốt lõi trong thời đại mới. Việc làm chủ công nghệ không chỉ phục vụ cá nhân mà gắn liền với sứ mệnh phát triển kinh tế và chuyển đổi số quốc gia.
- **Đạo đức nghề nghiệp của kỹ sư tương lai:** Mối quan hệ giữa cơ sở hạ tầng (công nghệ) và kiến trúc thượng tầng (đạo đức, pháp luật) nhắc nhở kỹ sư tương lai về trách nhiệm xã hội; từ đó định hình ý thức kiểm soát rủi ro và giữ vững đạo đức khi phát triển các hệ thống lớn có tầm ảnh hưởng diện rộng như AI, Big Data hay An toàn thông tin.

---

### 2. Tự phê bình và phê bình; Đảng phải thường xuyên tự chỉnh đốn

> **Lưu ý khi làm bài thi:** Trình bày xong trọn vẹn nguyên tắc *Tự phê bình và phê bình* rồi mới sang nguyên tắc *Đảng phải thường xuyên tự chỉnh đốn*; không trộn lẫn, không viết tắt, và không đổi thứ tự trình bày 2 nguyên tắc.

#### a) Nguyên tắc Tự phê bình và phê bình

- Hồ Chí Minh coi tự phê bình và phê bình là việc làm thường xuyên, **"như mỗi ngày phải rửa mặt"**. Người viết trong *Di chúc*: *"Trong Đảng thực hành dân chủ rộng rãi, thường xuyên và nghiêm chỉnh tự phê bình và phê bình là cách tốt nhất để củng cố sự đoàn kết và thống nhất trong Đảng."* Người cho rằng, tự phê bình và phê bình là **"thang thuốc"** tốt nhất để làm cho phần tốt trong mỗi tổ chức và mỗi con người nảy nở như hoa mùa xuân và phần xấu bị mất dần đi.
- **Khái niệm:** Theo Hồ Chí Minh, *phê bình* là nêu lên những khuyết điểm của đồng chí khác, của tổ chức đảng nhằm phát huy ưu điểm và khắc phục khuyết điểm. *Tự phê bình* là bản thân tự mình soi rọi mình, tự nghiêm khắc, thật thà nhận, công khai nhận trước mặt mọi người khuyết điểm của mình để tìm cách sửa chữa. Tự phê bình và phê bình phải đi đôi với nhau, là phương pháp giáo dục, rèn luyện cán bộ, đảng viên.
- **Mục đích:** Góp ý giúp đồng chí, đồng nghiệp và tự bản thân kiểm điểm lại xem cái làm được và cái chưa làm được, làm hay hoặc còn thiếu sót, sai lầm; từ đó phát huy cái tốt, tìm ra biện pháp khắc phục sửa chữa cái chưa hay, cái khuyết điểm, sai lầm.
- **Thái độ, tinh thần:** Phải trung thực, kiên quyết, đúng người, đúng việc, phải có văn hóa... Trong Đảng, *"phải có tình đồng chí thương yêu lẫn nhau"*.
- **Phương pháp:** Công khai, có tổ chức, dân chủ, mềm dẻo, phải cụ thể, chính xác.
- **Vị trí:** Coi tự phê bình và phê bình là nguyên tắc sinh hoạt Đảng và là quy luật phát triển của Đảng, góp phần nâng cao năng lực lãnh đạo, sức chiến đấu, uy tín của tổ chức Đảng, của đội ngũ cán bộ, đảng viên.

#### b) Nguyên tắc Đảng phải thường xuyên tự chỉnh đốn

- Quyền lực của Đảng là do giai cấp công nhân, nhân dân lao động và toàn dân tộc giao phó. Đảng phải không ngừng tự chỉnh đốn bản thân mình. Hồ Chí Minh cho rằng, Đảng không có mục đích tự thân, Đảng không phải là tổ chức để làm quan phát tài mà Đảng từ trong xã hội mà ra, hoạt động vì Tổ quốc giàu mạnh, đồng bào sung sướng. Thường xuyên tự chỉnh đốn, do đó, trở thành một nhiệm vụ cực kỳ quan trọng trong xây dựng Đảng.
- Trong chỉnh đốn, đổi mới Đảng, Hồ Chí Minh cho rằng điều này càng đặc biệt quan trọng hơn khi Đảng đứng trước những thử thách lớn trong quá trình hoạt động, những lúc cách mạng chuyển giai đoạn, gặp khó khăn, vấp váp – những thời điểm dễ nảy sinh dao động trong quá trình nhận thức.
- Trong điều kiện Đảng cầm quyền, việc chỉnh đốn, đổi mới Đảng được Hồ Chí Minh coi là công việc thường xuyên và gắn bó với công tác tự phê bình và phê bình, nhằm ngăn chặn, hạn chế, đẩy lùi mọi biểu hiện thoái hóa, biến chất của cán bộ, đảng viên.
- Hồ Chí Minh lưu ý việc chỉnh đốn, đổi mới Đảng là công việc vô cùng hệ trọng, đòi hỏi sự chuẩn bị chu đáo, có tổ chức lãnh đạo chặt chẽ và từng bước thực hiện đúng quy định, quy trình: **chỉnh đốn cán bộ rồi mới chỉnh đốn chi bộ, chỉnh đốn tư tưởng rồi mới chỉnh đốn tổ chức**; chỉnh huấn cán bộ cấp cao là công việc của Trung ương, do Trung ương thực hiện, có sự chỉ đạo và kiểm tra chặt chẽ vì có quan hệ tới toàn bộ công tác chỉnh đốn Đảng. Nguyên tắc này cho tới nay vẫn có giá trị lý luận, thời sự thiết thực.

#### c) Ý nghĩa trong công tác xây dựng Đảng hiện nay (Vận dụng – tham khảo)

- Thực hiện tự phê bình và phê bình khuyến khích, tạo điều kiện để các đảng viên mạnh dạn góp ý lẫn nhau, thẳng thắn chỉ ra những hạn chế trong công tác trên cơ sở giúp nhau cùng tiến bộ, tránh tình trạng đoàn kết một chiều, bằng mặt nhưng không bằng lòng. Trên thực tế, những cán bộ, đảng viên thoái hóa, biến chất, tham ô, tham nhũng, hủ hóa, vi phạm tư cách đảng viên suy cho cùng nguyên nhân là do không thường xuyên, nghiêm chỉnh tự phê bình và tiếp thu phê bình.
- Tự phê bình và phê bình góp phần uốn nắn những lệch lạc trong nhận thức; ngăn chặn suy thoái tư tưởng chính trị, đạo đức, lối sống; khắc phục tư tưởng ngại khó, ngại khổ; tư tưởng chủ quan, nóng vội, duy ý chí; nói thẳng, nói thật; nhận rõ khuyết điểm, yếu kém, sai phạm để xây dựng, củng cố sự đoàn kết thống nhất trong Đảng, xây dựng tổ chức cơ sở đảng trong sạch vững mạnh, nâng cao đạo đức cách mạng, chống chủ nghĩa cá nhân.
- Công tác xây dựng Đảng kết hợp với chỉnh đốn Đảng là hết sức quan trọng, cấp bách, triển khai hài hòa, chặt chẽ, hiệu quả giữa **"xây" và "chống"**, **"chống" và "xây"** nhằm tạo chuyển biến thực chất.
- Phải có quyết tâm chính trị cao, nỗ lực lớn, hành động quyết liệt, sự vào cuộc của cả hệ thống chính trị và nhân dân; tiến hành kiên quyết, kiên trì, có lộ trình cụ thể, không nóng vội; **không có vùng cấm, không có ngoại lệ**.
- Xây dựng và chỉnh đốn Đảng phải toàn diện, đồng bộ, triệt để, thường xuyên không ngừng nghỉ về các mặt chính trị, tư tưởng, đạo đức, tổ chức, cán bộ.

#### d) Mối quan hệ giữa hai nguyên tắc

- Nguyên tắc *tự phê bình và phê bình* và nguyên tắc *Đảng phải thường xuyên tự chỉnh đốn* có mối quan hệ mật thiết, gắn bó, tác động qua lại lẫn nhau.
- Trong đó, **tự phê bình và phê bình là điều kiện, cơ sở** để thực hiện nguyên tắc Đảng phải thường xuyên tự chỉnh đốn. Bởi chỉnh đốn Đảng đòi hỏi chỉnh đốn cán bộ trước rồi mới chỉnh đốn chi bộ, chỉnh đốn tư tưởng trước rồi mới chỉnh đốn tổ chức; muốn chỉnh đốn cán bộ hiệu quả thì phải làm tốt tự phê bình và phê bình.
- Thực hiện tự phê bình và phê bình giúp đảng viên thẳng thắn góp ý cùng tiến bộ, khắc phục căn nguyên của tình trạng thoái hóa, biến chất, tham ô, tham nhũng.
- Cả hai nguyên tắc đều được Hồ Chí Minh coi là công việc thường xuyên của Đảng, nhất là trong điều kiện Đảng cầm quyền, nhằm phát huy cái tốt, cái hay và lọc bỏ cái xấu, cái dở thông qua rèn luyện thường xuyên của mỗi cán bộ, đảng viên.

---

## B. Tư tưởng Hồ Chí Minh về Nhà nước

### 1. Nhà nước dân chủ (4 tiêu chí)

> **Câu hỏi tham khảo:** Phân tích 2 trong 4 tiêu chí *(4 điểm)* hoặc phân tích cả 4 tiêu chí *(6 điểm)*.

1. **Bản chất giai cấp của Nhà nước dân chủ:**
   - *Nhà nước mang bản chất giai cấp công nhân:*
     - Đảng Cộng sản Việt Nam giữ vị trí và vai trò cầm quyền.
     - Tính định hướng xã hội chủ nghĩa trong sự phát triển đất nước.
     - Nguyên tắc tổ chức cơ bản là nguyên tắc tập trung dân chủ.
   - *Bản chất giai cấp công nhân thống nhất với tính nhân dân, tính dân tộc:*
     - Lịch sử hình thành Nhà nước Việt Nam.
     - Nhà nước bảo vệ lợi ích của nhân dân, dân tộc.
     - Nhà nước thực hiện nhiệm vụ dân tộc giao phó.
2. **Nhà nước của nhân dân:**
   - Tất cả mọi quyền lực trong nhà nước và trong xã hội đều thuộc về nhân dân.
   - Dân là chủ, dân làm chủ.
   - Nhân dân có quyền kiểm soát nhà nước.
   - Xây dựng luật pháp dân chủ và là công cụ quyền lực của nhân dân.
3. **Nhà nước do nhân dân:**
   - Do dân lựa chọn, bầu ra những đại biểu của mình.
   - Dân làm chủ, do dân ủng hộ, giúp đỡ, đóng thuế.
   - Nhân dân có quyền tham gia quản lý nhà nước.
   - Tạo mọi điều kiện để nhân dân thực hiện đầy đủ những quyền mà Hiến pháp và pháp luật đã quy định.
4. **Nhà nước vì nhân dân:**
   - Nhà nước phục vụ lợi ích và nguyện vọng chính đáng của nhân dân.
   - Nhà nước không có đặc quyền, đặc lợi, thực sự trong sạch, cần kiệm liêm chính.
   - Nhà nước thực sự của dân, do dân tổ chức, xây dựng và kiểm soát.
   - Từ Chủ tịch trở xuống đều là công bộc của dân.

---

### 2. Nhà nước trong sạch, vững mạnh (2 tiêu chí)

> **Câu hỏi tham khảo (6 điểm):** Phân tích nội dung và vận dụng, liên hệ với quá trình xây dựng Nhà nước ta hiện nay (thực trạng và giải pháp).

1. **Kiểm soát quyền lực của Nhà nước:**
   - Về hình thức, cần phát huy vai trò, trách nhiệm của Đảng Cộng sản Việt Nam.
   - Dựa trên cách thức tổ chức bộ máy nhà nước và việc phân công, phân nhiệm giữa các cơ quan thực thi quyền lực của nhà nước.
   - Nhân dân là chủ thể tối cao của quyền lực nhà nước, vì vậy có quyền kiểm soát quyền lực nhà nước.
2. **Phòng, chống tiêu cực trong Nhà nước:**
   - *Đề phòng và khắc phục những tiêu cực trong hoạt động của Nhà nước:*
     - **Một là:** Đặc quyền, đặc lợi.
     - **Hai là:** Tham ô, lãng phí, quan liêu.
     - **Ba là:** "Tư túng", "chia rẽ", "kiêu ngạo".
   - *Các biện pháp cơ bản theo Hồ Chí Minh:*
     - Nâng cao trình độ dân chủ trong xã hội, thực hành dân chủ rộng rãi, phát huy quyền làm chủ của nhân dân.
     - Pháp luật của Nhà nước, kỷ luật của Đảng phải nghiêm minh.
     - Kết hợp thực hiện tính nghiêm minh của luật pháp và đẩy mạnh giáo dục đạo đức.
     - Thực hiện việc nêu gương, tu dưỡng đạo đức trong cán bộ.
     - Huy động sức mạnh của chủ nghĩa yêu nước.

### Vận dụng, liên hệ với quá trình xây dựng Nhà nước ta hiện nay

- **Xây dựng Đảng thật sự trong sạch, vững mạnh:**
  - Phải đề ra đường lối, chủ trương đúng đắn.
  - Phải tổ chức thực hiện thật tốt đường lối, chủ trương của Đảng.
  - Phải chú trọng hơn nữa công tác chỉnh đốn Đảng.
- **Xây dựng Nhà nước:**
  - Phải xây dựng Nhà nước thật sự trong sạch, vững mạnh.
  - Đổi mới, tăng cường sự lãnh đạo của Đảng đối với Nhà nước.$md$,
        0,
        3,
        true
    ),
    (
        v_course_id,
        v_section_id,
        'theory',
        'Chương 5: Tư tưởng Hồ Chí Minh về Đại đoàn kết toàn dân tộc',
        'Vai trò chiến lược của đại đoàn kết toàn dân tộc, 4 điều kiện xây dựng khối đại đoàn kết và liên hệ trách nhiệm sinh viên hiện nay.',
        '',
        $md$## A. Vai trò của đại đoàn kết toàn dân tộc

### 1. Đại đoàn kết toàn dân tộc là vấn đề có ý nghĩa chiến lược, quyết định thành công của cách mạng

- Hồ Chí Minh chỉ ra rằng, trong thời đại mới, để đánh bại các thế lực đế quốc thực dân phải tập hợp được tất cả mọi lực lượng có thể tập hợp, xây dựng được khối đại đoàn kết dân tộc bền vững.
- Để quy tụ được mọi lực lượng vào khối đại đoàn kết toàn dân, cần phải có chính sách và phương pháp phù hợp với từng đối tượng cách mạng. Chính sách mặt trận của Đảng ta và Chủ tịch Hồ Chí Minh đặt ra là để thực hiện đoàn kết dân tộc.

### 2. Đại đoàn kết toàn dân tộc là một mục tiêu, nhiệm vụ hàng đầu của cách mạng Việt Nam

- **Đại đoàn kết là mục tiêu, nhiệm vụ hàng đầu của Đảng:** Đại đoàn kết dân tộc phải được xác định là mục tiêu, nhiệm vụ hàng đầu của Đảng, phải được quán triệt trong tất cả mọi lĩnh vực từ đường lối, chủ trương, chính sách tới hoạt động thực tiễn của Đảng.
- **Đại đoàn kết dân tộc là nhiệm vụ hàng đầu của mọi giai đoạn cách mạng:** Trên cơ sở của đường lối đúng, Đảng phải cụ thể hóa thành những mục tiêu, nhiệm vụ và phương pháp cách mạng phù hợp với từng giai đoạn lịch sử để lôi kéo, tập hợp quần chúng, tạo thực lực cho cách mạng. Thực lực đó chính là khối đại đoàn kết dân tộc.
- **Đại đoàn kết dân tộc là nhiệm vụ hàng đầu của cả dân tộc:** Bởi vì cách mạng là sự nghiệp của quần chúng, phải do quần chúng, vì quần chúng. Từ trong phong trào đấu tranh để tự giải phóng và xây dựng xã hội mới tốt đẹp, quần chúng nảy sinh nhu cầu đoàn kết và sự hợp tác.
- Đảng có sứ mệnh thức tỉnh, tập hợp, hướng dẫn quần chúng, chuyển những nhu cầu, đòi hỏi khách quan, tự phát của quần chúng thành những đòi hỏi tự giác, thành hiện thực có tổ chức trong khối đại đoàn kết, tạo thành sức mạnh tổng hợp trong cuộc đấu tranh vì độc lập của dân tộc, tự do cho nhân dân và hạnh phúc cho con người.

> **Vận dụng tham khảo:** Trách nhiệm của sinh viên trong việc xây dựng khối đại đoàn kết dân tộc hiện nay.

- **Tỉnh táo trên không gian mạng:** Chủ động học tập, nhận thức rõ các âm mưu *"diễn biến hòa bình"*, chia rẽ vùng miền, sắc tộc; tỉnh táo khi tiếp cận thông tin, không chia sẻ các bài viết độc hại và tích cực đấu tranh phản bác các luận điệu xuyên tạc trên mạng xã hội.
- **Ứng dụng tri thức và công nghệ thu hẹp khoảng cách:** Dùng tri thức, công nghệ và tư duy hệ thống để giải quyết các bài toán thực tế của đất nước; phát triển các giải pháp số giúp thu hẹp khoảng cách giàu nghèo và trình độ phát triển giữa các vùng miền, củng cố nội lực quốc gia.
- **Tích cực tham gia hoạt động tình nguyện vì cộng đồng:** Hăng hái tham gia các phong trào như *Mùa hè xanh*, chiến dịch tình nguyện, hỗ trợ đồng bào vùng sâu vùng xa, vùng chịu thiên tai để gắn kết trí thức trẻ với các tầng lớp nhân dân, thắt chặt tình đồng bào.
- **Xây dựng đoàn kết từ môi trường học đường:** Tôn trọng sự đa dạng văn hóa, phong tục và hoàn cảnh của bạn bè đến từ mọi miền Tổ quốc; sẵn sàng chia sẻ, giúp đỡ lẫn nhau trong học tập và cuộc sống, tạo dựng khối đoàn kết vững chắc từ chính những tập thể nhỏ như lớp học, giảng đường.

---

## B. Điều kiện để xây dựng khối đại đoàn kết toàn dân tộc

1. **Một là, phải lấy lợi ích chung làm điểm quy tụ, đồng thời tôn trọng các lợi ích khác biệt chính đáng:** Phải chú trọng xử lý các mối quan hệ lợi ích rất đa dạng, phong phú trong xã hội Việt Nam. Chỉ có xử lý tốt quan hệ lợi ích, trong đó tìm ra điểm tương đồng, lợi ích chung thì mới đoàn kết được lực lượng toàn dân tộc.
2. **Hai là, phải kế thừa truyền thống yêu nước, nhân nghĩa, đoàn kết của dân tộc:** Bởi truyền thống đó là nguồn gốc sức mạnh vô địch để cả dân tộc chiến đấu và chiến thắng thiên tai, địch họa, làm cho đất nước được trường tồn, bản sắc dân tộc được giữ vững và phát huy.
3. **Ba là, phải có lòng khoan dung, độ lượng với con người:** Hồ Chí Minh luôn đề cao phẩm chất bao dung, vị tha, coi đó là điều kiện quan trọng để hóa giải mâu thuẫn, thu phục lòng người và tạo nên sự gắn kết giữa các tầng lớp xã hội trong một khối thống nhất vì lợi ích quốc gia – dân tộc.
4. **Bốn là, phải có niềm tin vào nhân dân.**$md$,
        0,
        4,
        true
    ),
    (
        v_course_id,
        v_section_id,
        'theory',
        'Chương 6: Tư tưởng Hồ Chí Minh về Văn hóa & Đạo đức cách mạng',
        'Định nghĩa và 3 vai trò của văn hóa, 3 nguyên tắc xây dựng đạo đức cách mạng cùng gợi ý trả lời câu hỏi vận dụng cho sinh viên.',
        '',
        $md$## A. Vai trò của văn hóa

### Định nghĩa văn hóa theo nghĩa rộng (tháng 8/1943)

> *"Vì lẽ sinh tồn cũng như mục đích của cuộc sống, loài người mới sáng tạo và phát minh ra ngôn ngữ, chữ viết, đạo đức, pháp luật, khoa học, tôn giáo, văn học, nghệ thuật, những công cụ cho sinh hoạt hằng ngày về mặc, ăn, ở và các phương thức sử dụng. Toàn bộ những sáng tạo và phát minh đó tức là văn hóa. Văn hóa là sự tổng hợp của mọi phương thức sinh hoạt cùng với biểu hiện của nó mà loài người đã sản sinh ra nhằm thích ứng những nhu cầu đời sống và đòi hỏi của sự sinh tồn."*

### 1. Văn hóa là mục tiêu, động lực của sự nghiệp cách mạng

- **Văn hóa là mục tiêu:** Mục tiêu của cách mạng Việt Nam là độc lập dân tộc và chủ nghĩa xã hội, độc lập dân tộc gắn liền với chủ nghĩa xã hội. Như vậy, cùng với chính trị, kinh tế, xã hội, văn hóa nằm trong mục tiêu chung của toàn bộ tiến trình cách mạng.
- **Văn hóa là động lực:** Di sản Hồ Chí Minh cho chúng ta một nhìn nhận về động lực phát triển đất nước, bao gồm: động lực vật chất và tinh thần; động lực cộng đồng và cá nhân; nội lực và ngoại lực. Tất cả quy tụ ở con người và đều có thể được xem xét dưới góc độ văn hóa.

### 2. Văn hóa là một mặt trận

- Văn hóa là một trong bốn nội dung chính của đời sống kinh tế – xã hội, quan trọng ngang các vấn đề kinh tế, chính trị và xã hội. Nội dung mặt trận văn hóa phong phú, đấu tranh trên các lĩnh vực tư tưởng, đạo đức, lối sống... Mặt trận văn hóa là cuộc chiến đấu trên lĩnh vực văn hóa.
- Theo Hồ Chí Minh, dân tộc ta là một dân tộc anh hùng, thời đại ta là một thời đại vẻ vang. Vì vậy, chiến sĩ văn nghệ phải có những tác phẩm xứng đáng với dân tộc anh hùng và thời đại vẻ vang.

### 3. Văn hóa phục vụ quần chúng nhân dân

- Theo Người, mọi hoạt động văn hóa phải trở về với cuộc sống thực tại của quần chúng, phản ánh được tư tưởng và khát vọng của quần chúng, định hướng giá trị cho quần chúng.
- Chiến sĩ văn hóa phải hiểu và đánh giá đúng quần chúng. Quần chúng là những người sáng tác rất hay; họ là những người thẩm định khách quan, trung thực, chính xác các sản phẩm văn nghệ. Nhân dân phải là những người được hưởng thụ các giá trị văn hóa.

> **Câu hỏi vận dụng:** Trách nhiệm của sinh viên trong việc giữ gìn và phát huy bản sắc văn hóa dân tộc?

- **Tìm hiểu và bảo vệ giá trị truyền thống:** Tích cực tìm hiểu về lịch sử, phong tục tập quán, nghệ thuật truyền thống và các giá trị đạo đức tốt đẹp của dân tộc; nuôi dưỡng lòng tự hào văn hóa, đồng thời xây dựng "bộ lọc" tỉnh táo để nhận diện, phê phán các xu hướng lai căng độc hại hoặc hành vi xuyên tạc giá trị truyền thống.
- **Ứng dụng công nghệ quảng bá văn hóa Việt:** Tận dụng thế mạnh công nghệ, kỹ năng số và mạng xã hội để quảng bá nét đẹp Việt Nam (ẩm thực, trang phục, danh thắng) ra cộng đồng; tích cực tham gia hoặc sáng tạo các dự án số hóa di sản, sáng tạo nội dung văn hóa nghệ thuật để đưa giá trị truyền thống tiếp cận gần hơn với giới trẻ.
- **Giữ gìn sự trong sáng của tiếng Việt và phong tục:** Giữ gìn sự trong sáng của tiếng Việt trong giao tiếp và trên không gian mạng; trân trọng, duy trì các nghi lễ, phong tục ý nghĩa trong các dịp lễ Tết truyền thống; tích cực tham gia các câu lạc bộ nghệ thuật dân gian, ngày hội văn hóa tại trường học và địa phương.
- **Hội nhập có chọn lọc:** Khi học tập, làm việc hoặc giao lưu với bạn bè quốc tế, chủ động và tự tin giới thiệu bản sắc văn hóa Việt Nam; tiếp thu tinh hoa, tri thức và văn minh của nhân loại một cách có chọn lọc để làm giàu thêm nội lực văn hóa nước nhà, tránh tâm lý sùng ngoại mù quáng.

---

## B. Nguyên tắc xây dựng đạo đức cách mạng

### 1. Nói đi đôi với làm, nêu gương về đạo đức

- Lời nói phải đi đôi với việc làm thì mới đem lại hiệu quả thiết thực cho bản thân mình và có tác dụng đối với người khác.
- **Chống:** nói nhiều làm ít, nói mà không làm, nói một đằng làm một nẻo, không gương mẫu.
- **Cơ sở:**
  > *"Quần chúng chỉ quý mến những người có tư cách đạo đức. Muốn hướng dẫn nhân dân, mình phải làm mực thước cho người ta bắt chước."* — Hồ Chí Minh
- C. Mác kết luận: Người ta soi mình qua người khác để điều chỉnh hành vi của mình.
- Có tấm gương chung và riêng, lớn và nhỏ, xa và gần, trong đó tấm gương của những người tiêu biểu, người tốt, việc tốt có ý nghĩa rất quan trọng. Bác là một tấm gương lớn.

### 2. Xây đi đôi với chống

- **3 xây:**
  1. Nâng cao ý thức trách nhiệm.
  2. Tăng cường quản lý kinh tế – tài chính.
  3. Cải tiến kỹ thuật.
- **3 chống:**
  1. Tham ô.
  2. Lãng phí.
  3. Quan liêu.
- Phải tạo thành phong trào quần chúng rộng rãi.

### 3. Tu dưỡng đạo đức suốt đời

- **Cơ sở:**
  > *"Đạo đức cách mạng không phải trên trời sa xuống. Nó do đấu tranh, rèn luyện bền bỉ hàng ngày mà phát triển và củng cố. Cũng như ngọc càng mài càng sáng, vàng càng luyện càng trong."* — Hồ Chí Minh
- **Đối với mỗi người:** Việc tu dưỡng đạo đức được thực hiện trong hoạt động thực tiễn, lao động, học tập và trong tất cả mối quan hệ xã hội.

> **Câu hỏi vận dụng tham khảo:** Liên hệ với quá trình tu dưỡng, rèn luyện đạo đức sinh viên hiện nay?

- **Nói đi đôi với làm trong học tập và nghiên cứu:** Học đi đôi với hành, lý luận phải gắn liền với thực tiễn. Sinh viên cần rèn luyện tính trung thực tuyệt đối trong học tập, thi cử và nghiên cứu khoa học (nói không với gian lận, đạo văn); đồng thời giữ chữ tín và có trách nhiệm cao nhất với lời nói, cam kết của bản thân trong các dự án tập thể.
- **Kết hợp "xây" và "chống" trong rèn luyện bản thân:** Song song với việc "xây" dựng tinh thần tự học, lòng trắc ẩn, văn hóa tình nguyện và cống hiến vì cộng đồng, sinh viên phải quyết liệt "chống" lại các biểu hiện lệch chuẩn; thẳng thắn đấu tranh với thói lười biếng, ích kỷ, lối sống thực dụng và các hành vi ứng xử độc hại trên không gian mạng.
- **Kiên trì tu dưỡng hằng ngày:** Đạo đức cách mạng không phải tự nhiên mà có, mà phải qua rèn giũa hằng ngày như *"ngọc càng mài càng sáng"*. Sinh viên cần coi việc tu dưỡng là một hành trình liên tục để tự soi, tự sửa; bắt đầu từ việc giữ kỷ luật cá nhân, văn hóa ứng xử văn minh với thầy cô, bạn bè cho đến khi bước ra môi trường làm việc chuyên nghiệp.$md$,
        0,
        5,
        true
    );
END $$;
