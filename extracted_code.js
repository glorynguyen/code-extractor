// EXTRACTED CODE FOR: "upload images bug"
// =====================================


// uploadImagesDB: Compress and upload images as base64 to Firebase
// Line 108
{
            const files = document.getElementById('popup-image-upload').files;
            if (files.length === 0) return alert('Chọn ảnh đã Vinh ơi!');

            const progressDiv = document.getElementById('upload-progress');
            const progressFill = document.getElementById('progress-fill');
            const progressText = document.getElementById('progress-text');

            progressDiv.classList.add('active');

            const ev = allEvents[currentEventId];
            const existingImages = ev.images || [];
            const newBase64Images = [];

            for (let i = 0; i < files.length; i++) {
                progressText.textContent = `Đang nén ảnh ${i + 1}/${files.length}...`;
                progressFill.style.width = `${((i + 1) / files.length) * 100}%`;
                const base64 = await compressImage(files[i]);
                newBase64Images.push(base64);
            }

            const updatedImages = [...existingImages, ...newBase64Images];

            try {
                await db.ref(`trips/dalat/timeline/${currentEventId}`).update({ images: updatedImages });
                document.getElementById('popup-image-upload').value = "";
                progressDiv.classList.remove('active');
                alert('✅ Đã lưu ảnh vào DB!');
            } catch (e) {
                alert('Lỗi: Có thể do ảnh quá nặng, hãy thử tải ít ảnh hơn.');
                console.error(e);
            }
        }

  // compressImage: Compress image to base64 JPEG (max 800px, 70% quality)
  // Line 80
{
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = (event) => {
                    const img = new Image();
                    img.src = event.target.result;
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        const MAX_WIDTH = 800; // Giới hạn chiều rộng để giảm dung lượng
                        let width = img.width;
                        let height = img.height;

                        if (width > MAX_WIDTH) {
                            height *= MAX_WIDTH / width;
                            width = MAX_WIDTH;
                        }
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, width, height);
                        // Xuất ra base64 dạng jpeg chất lượng 0.7 cho nhẹ
                        resolve(canvas.toDataURL('image/jpeg', 0.7));
                    };
                };
            });
        }

// -------------------------------------

// renderTimeline: Render events grouped by time, sorted chronologically with timeline UI
// Line 28
{
            const container = document.getElementById('timeline-container');
            const empty = document.getElementById('empty-state');
            container.innerHTML = "";

            const eventsArray = Object.keys(data).map(key => ({ id: key, ...data[key] }));
            const filtered = eventsArray.filter(ev => ev.day === currentDay);

            if (filtered.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');

            const groups = filtered.reduce((acc, item) => {
                if (!acc[item.time]) acc[item.time] = [];
                acc[item.time].push(item);
                return acc;
            }, {});

            const sortedTimes = Object.keys(groups).sort((a, b) => a.localeCompare(b));

            sortedTimes.forEach(time => {
                const items = groups[time];
                container.innerHTML += `
                <div class="relative">
                    <div class="absolute -left-[30px] top-1 w-5 h-5 bg-white border-4 border-green-500 rounded-full z-10 shadow-sm"></div>
                    <div class="flex justify-between items-center mb-2">
                        <span class="text-xs font-bold text-green-700 bg-green-100 px-2 py-1 rounded-lg">${time}</span>
                    </div>
                    <div class="flex gap-3 overflow-x-auto pb-4 snap-x scrollbar-hide">
                        ${items.map((ev, index) => `
                            <div onclick="showEventDetail('${ev.id}')" 
                                class="w-full min-w-[90%] bg-white ${ev.images ? 'has-images' : ''} snap-start p-4 rounded-2xl shadow-sm border border-gray-100 relative cursor-pointer">
                                <div class="flex justify-between">
                                    <h4 class="font-bold text-gray-800">${ev.title}</h4>
                                    <div class="admin-only gap-2">
                                        <button onclick="event.stopPropagation(); openEditModal('${ev.id}')" class="text-blue-500 text-[10px] font-bold">SỬA</button>
                                        <button onclick="event.stopPropagation(); deleteEvent('${ev.id}')" class="text-red-400 text-[10px] font-bold">XÓA</button>
                                    </div>
                                </div>
                                <p class="text-xs text-gray-500 mt-1 line-clamp-2">${ev.desc || ''}</p>
                            </div>
                        `).join('')}
                    </div>
                </div>`;
            });
        }

  // showEventDetail: Open popup modal with event details and image carousel
  // Line 152
{
            currentEventId = id;
            currentSlide = 0;
            updatePopupData();
            document.getElementById('image-popup').style.display = 'flex';
        }

    // updatePopupData: Refresh popup content with current event data from allEvents
    // Line 159
{
            const ev = allEvents[currentEventId];
            if (!ev) return closeImagePopup();

            document.getElementById('popup-title').textContent = ev.title;
            document.getElementById('popup-time').textContent = `🕐 ${ev.time}`;
            const descContainer = document.getElementById('popup-desc');
            descContainer.innerHTML = processDescription(ev.desc || '');

            const images = ev.images || [];
            if (images.length > 0) {
                document.getElementById('carousel-container').style.display = 'block';
                document.getElementById('no-images').style.display = 'none';
                renderCarousel(images);
                renderThumbnails(images);
            } else {
                document.getElementById('carousel-container').style.display = 'none';
                document.getElementById('no-images').style.display = 'block';
                document.getElementById('thumbnail-section').style.display = 'none';
            }
        }

      // closeImagePopup: Close event detail popup and reset state
      // Line 214
{
            if (e && e.target.id !== 'image-popup') return;
            document.getElementById('image-popup').style.display = 'none';
            currentEventId = null;
        }

      // processDescription: Parse description text and extract/linkify Google Maps URLs
      // Line 292
{
            if (!desc) return '';
            let text = desc;
            let mapLink = "";
            const urlRegex = /(https?:\/\/[^\s]+)/g;
            const matches = text.match(urlRegex);

            if (matches) {
                mapLink = matches[0];
                text = text.replace(mapLink, "").trim();
            }

            return `
                <p class="text-sm text-gray-600 leading-relaxed">${text}</p>
                ${mapLink ? `
                    <a href="${mapLink}" target="_blank" class="mt-4 inline-flex items-center justify-center gap-2 w-full font-bold text-blue-600 bg-blue-50 py-3 rounded-xl border border-blue-100 shadow-sm">
                        📍 Xem vị trí trên Bản đồ
                    </a>
                ` : ''}
            `;
        }

      // renderCarousel: Render image carousel with navigation dots
      // Line 181
{
            const container = document.getElementById('carousel-images');
            const dots = document.getElementById('carousel-dots');
            container.innerHTML = images.map((src, i) => `
                    <img src="${src}" 
                        onclick="openZoom('${src}')" 
                        class="carousel-image cursor-zoom-in ${i === currentSlide ? 'active' : ''}">
                `).join('');

                        dots.innerHTML = images.map((_, i) => `
                    <div class="carousel-dot ${i === currentSlide ? 'active' : ''}" onclick="currentSlide=${i};updatePopupData()"></div>
                `).join('');
        }

      // renderThumbnails: Render thumbnail grid with delete buttons (admin only)
      // Line 195
{
            const section = document.getElementById('thumbnail-section');
            const grid = document.getElementById('thumbnail-grid');
            section.style.display = 'block';
            grid.innerHTML = images.map((src, i) => `
                <div class="thumbnail-item">
                    <img src="${src}">
                    <button class="thumbnail-delete" onclick="deleteImage(${i})">×</button>
                </div>
            `).join('');
        }

  // openEditModal: Show modal for editing existing event with pre-filled data
  // Line 237
{
            const ev = allEvents[id];
            document.getElementById('modal-title').innerText = "📝 Sửa hoạt động";
            document.getElementById('edit-id').value = id;
            document.getElementById('input-day').value = ev.day;
            document.getElementById('input-time').value = ev.time;
            document.getElementById('input-title').value = ev.title;
            document.getElementById('input-desc').value = ev.desc || "";
            document.getElementById('add-modal').classList.remove('hidden');
        }

  // deleteEvent: Delete event from Firebase with confirmation
  // Line 262
{
            if (confirm("Xóa mốc này hả Vinh?")) db.ref(`trips/dalat/timeline/${id}`).remove();
        }

// -------------------------------------

// deleteImage: Remove specific image from event.images array
// Line 142
{
            if (!confirm('Xóa ảnh này?')) return;
            const images = allEvents[currentEventId].images;
            images.splice(index, 1);
            db.ref(`trips/dalat/timeline/${currentEventId}`).update({
                images: images.length > 0 ? images : null
            });
        }

// -------------------------------------

// updatePopupData: Refresh popup content with current event data from allEvents
// Line 159
{
            const ev = allEvents[currentEventId];
            if (!ev) return closeImagePopup();

            document.getElementById('popup-title').textContent = ev.title;
            document.getElementById('popup-time').textContent = `🕐 ${ev.time}`;
            const descContainer = document.getElementById('popup-desc');
            descContainer.innerHTML = processDescription(ev.desc || '');

            const images = ev.images || [];
            if (images.length > 0) {
                document.getElementById('carousel-container').style.display = 'block';
                document.getElementById('no-images').style.display = 'none';
                renderCarousel(images);
                renderThumbnails(images);
            } else {
                document.getElementById('carousel-container').style.display = 'none';
                document.getElementById('no-images').style.display = 'block';
                document.getElementById('thumbnail-section').style.display = 'none';
            }
        }

  // closeImagePopup: Close event detail popup and reset state
  // Line 214
{
            if (e && e.target.id !== 'image-popup') return;
            document.getElementById('image-popup').style.display = 'none';
            currentEventId = null;
        }

  // processDescription: Parse description text and extract/linkify Google Maps URLs
  // Line 292
{
            if (!desc) return '';
            let text = desc;
            let mapLink = "";
            const urlRegex = /(https?:\/\/[^\s]+)/g;
            const matches = text.match(urlRegex);

            if (matches) {
                mapLink = matches[0];
                text = text.replace(mapLink, "").trim();
            }

            return `
                <p class="text-sm text-gray-600 leading-relaxed">${text}</p>
                ${mapLink ? `
                    <a href="${mapLink}" target="_blank" class="mt-4 inline-flex items-center justify-center gap-2 w-full font-bold text-blue-600 bg-blue-50 py-3 rounded-xl border border-blue-100 shadow-sm">
                        📍 Xem vị trí trên Bản đồ
                    </a>
                ` : ''}
            `;
        }

  // renderCarousel: Render image carousel with navigation dots
  // Line 181
{
            const container = document.getElementById('carousel-images');
            const dots = document.getElementById('carousel-dots');
            container.innerHTML = images.map((src, i) => `
                    <img src="${src}" 
                        onclick="openZoom('${src}')" 
                        class="carousel-image cursor-zoom-in ${i === currentSlide ? 'active' : ''}">
                `).join('');

                        dots.innerHTML = images.map((_, i) => `
                    <div class="carousel-dot ${i === currentSlide ? 'active' : ''}" onclick="currentSlide=${i};updatePopupData()"></div>
                `).join('');
        }

    // openZoom: Open full-screen zoom overlay for image
    // Line 314
{
            const overlay = document.getElementById('zoom-overlay');
            const zoomImg = document.getElementById('zoom-img');
            zoomImg.src = src;
            overlay.classList.remove('hidden');
            
            // Tùy chọn: Reset zoom khi mở
            zoomImg.style.transform = 'scale(1)';
        }

  // renderThumbnails: Render thumbnail grid with delete buttons (admin only)
  // Line 195
{
            const section = document.getElementById('thumbnail-section');
            const grid = document.getElementById('thumbnail-grid');
            section.style.display = 'block';
            grid.innerHTML = images.map((src, i) => `
                <div class="thumbnail-item">
                    <img src="${src}">
                    <button class="thumbnail-delete" onclick="deleteImage(${i})">×</button>
                </div>
            `).join('');
        }

    // deleteImage: Remove specific image from event.images array
    // Line 142
{
            if (!confirm('Xóa ảnh này?')) return;
            const images = allEvents[currentEventId].images;
            images.splice(index, 1);
            db.ref(`trips/dalat/timeline/${currentEventId}`).update({
                images: images.length > 0 ? images : null
            });
        }

// -------------------------------------

// renderCarousel: Render image carousel with navigation dots
// Line 181
{
            const container = document.getElementById('carousel-images');
            const dots = document.getElementById('carousel-dots');
            container.innerHTML = images.map((src, i) => `
                    <img src="${src}" 
                        onclick="openZoom('${src}')" 
                        class="carousel-image cursor-zoom-in ${i === currentSlide ? 'active' : ''}">
                `).join('');

                        dots.innerHTML = images.map((_, i) => `
                    <div class="carousel-dot ${i === currentSlide ? 'active' : ''}" onclick="currentSlide=${i};updatePopupData()"></div>
                `).join('');
        }

  // openZoom: Open full-screen zoom overlay for image
  // Line 314
{
            const overlay = document.getElementById('zoom-overlay');
            const zoomImg = document.getElementById('zoom-img');
            zoomImg.src = src;
            overlay.classList.remove('hidden');
            
            // Tùy chọn: Reset zoom khi mở
            zoomImg.style.transform = 'scale(1)';
        }

  // updatePopupData: Refresh popup content with current event data from allEvents
  // Line 159
{
            const ev = allEvents[currentEventId];
            if (!ev) return closeImagePopup();

            document.getElementById('popup-title').textContent = ev.title;
            document.getElementById('popup-time').textContent = `🕐 ${ev.time}`;
            const descContainer = document.getElementById('popup-desc');
            descContainer.innerHTML = processDescription(ev.desc || '');

            const images = ev.images || [];
            if (images.length > 0) {
                document.getElementById('carousel-container').style.display = 'block';
                document.getElementById('no-images').style.display = 'none';
                renderCarousel(images);
                renderThumbnails(images);
            } else {
                document.getElementById('carousel-container').style.display = 'none';
                document.getElementById('no-images').style.display = 'block';
                document.getElementById('thumbnail-section').style.display = 'none';
            }
        }

    // closeImagePopup: Close event detail popup and reset state
    // Line 214
{
            if (e && e.target.id !== 'image-popup') return;
            document.getElementById('image-popup').style.display = 'none';
            currentEventId = null;
        }

    // processDescription: Parse description text and extract/linkify Google Maps URLs
    // Line 292
{
            if (!desc) return '';
            let text = desc;
            let mapLink = "";
            const urlRegex = /(https?:\/\/[^\s]+)/g;
            const matches = text.match(urlRegex);

            if (matches) {
                mapLink = matches[0];
                text = text.replace(mapLink, "").trim();
            }

            return `
                <p class="text-sm text-gray-600 leading-relaxed">${text}</p>
                ${mapLink ? `
                    <a href="${mapLink}" target="_blank" class="mt-4 inline-flex items-center justify-center gap-2 w-full font-bold text-blue-600 bg-blue-50 py-3 rounded-xl border border-blue-100 shadow-sm">
                        📍 Xem vị trí trên Bản đồ
                    </a>
                ` : ''}
            `;
        }

    // renderThumbnails: Render thumbnail grid with delete buttons (admin only)
    // Line 195
{
            const section = document.getElementById('thumbnail-section');
            const grid = document.getElementById('thumbnail-grid');
            section.style.display = 'block';
            grid.innerHTML = images.map((src, i) => `
                <div class="thumbnail-item">
                    <img src="${src}">
                    <button class="thumbnail-delete" onclick="deleteImage(${i})">×</button>
                </div>
            `).join('');
        }

      // deleteImage: Remove specific image from event.images array
      // Line 142
{
            if (!confirm('Xóa ảnh này?')) return;
            const images = allEvents[currentEventId].images;
            images.splice(index, 1);
            db.ref(`trips/dalat/timeline/${currentEventId}`).update({
                images: images.length > 0 ? images : null
            });
        }

// -------------------------------------
