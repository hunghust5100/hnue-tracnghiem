/* ========================================================
   CLIENT-SIDE IMAGE COMPRESSION & SUPABASE STORAGE UPLOAD
   Compresses uploaded images using HTML5 Canvas -> WebP/JPEG
======================================================== */
(function () {
    let webpSupported = null;

    function supportsWebP() {
        if (webpSupported !== null) return webpSupported;
        try {
            const canvas = document.createElement('canvas');
            canvas.width = 2;
            canvas.height = 2;
            webpSupported = canvas.toDataURL('image/webp').startsWith('data:image/webp');
        } catch (e) {
            webpSupported = false;
        }
        return webpSupported;
    }

    function loadImageFromFile(file) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                resolve(img);
            };
            img.onerror = (err) => {
                URL.revokeObjectURL(url);
                reject(new Error('Không thể đọc tệp hình ảnh.'));
            };
            img.src = url;
        });
    }

    function canvasToBlob(canvas, mimeType, quality) {
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => {
                if (blob) resolve(blob);
                else reject(new Error('Không thể nén hình ảnh.'));
            }, mimeType, quality);
        });
    }

    async function compressImageFile(file, options = {}) {
        const maxWidth = options.maxWidth || 1280;
        const maxHeight = options.maxHeight || 1280;
        const quality = options.quality || 0.78;
        const preferWebP = options.preferWebP !== false && supportsWebP();

        const img = await loadImageFromFile(file);
        let { width, height } = img;

        // Scale down preserving aspect ratio
        if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Fill white background if converting to JPEG (handles transparent PNGs cleanly)
        const mimeType = preferWebP ? 'image/webp' : 'image/jpeg';
        if (mimeType === 'image/jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        let blob = await canvasToBlob(canvas, mimeType, quality);

        // If still over 800KB, try a second pass at lower quality
        if (blob.size > 800 * 1024 && quality > 0.55) {
            blob = await canvasToBlob(canvas, mimeType, 0.62);
        }

        const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
        const originalSize = file.size;
        const compressedSize = blob.size;
        const savingsPercent = originalSize > 0
            ? Math.max(0, Math.round((1 - compressedSize / originalSize) * 100))
            : 0;

        return {
            blob,
            ext,
            mimeType,
            width,
            height,
            originalSize,
            compressedSize,
            savingsPercent
        };
    }

    function formatBytes(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    async function uploadCompressedImage(file, folder = 'questions', options = {}) {
        if (!file || !file.type.startsWith('image/')) {
            throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).');
        }
        if (!window.sb) {
            throw new Error('Supabase chưa được khởi tạo.');
        }

        const compressed = await compressImageFile(file, options);
        const rand = Math.random().toString(36).slice(2, 9);
        const storagePath = `${folder}/${Date.now()}_${rand}.${compressed.ext}`;
        const bucket = window.APP_CONFIG.STORAGE_BUCKET || 'course-media';

        const { error: uploadError } = await window.sb.storage
            .from(bucket)
            .upload(storagePath, compressed.blob, {
                contentType: compressed.mimeType,
                cacheControl: '31536000',
                upsert: false
            });

        if (uploadError) {
            throw new Error('Lỗi tải ảnh lên Storage: ' + uploadError.message);
        }

        const { data } = window.sb.storage.from(bucket).getPublicUrl(storagePath);

        return {
            url: data.publicUrl,
            path: storagePath,
            originalSize: compressed.originalSize,
            compressedSize: compressed.compressedSize,
            savingsPercent: compressed.savingsPercent,
            summary: `${formatBytes(compressed.originalSize)} → ${formatBytes(compressed.compressedSize)} (-${compressed.savingsPercent}%)`
        };
    }

    window.ImageCompressor = {
        compressImageFile,
        uploadCompressedImage,
        formatBytes
    };
})();
