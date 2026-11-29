// 상세 데이터는 컨트롤러가 Thymeleaf 모델로 전달한다.
const visibilityBtn = document.getElementById('festival-visibility');
const statusBadge = document.getElementById('festival-status');
const feedbackEl = document.getElementById('festival-detail-feedback');

function showFeedback(message, isError = false) {
    if (!feedbackEl) return;
    feedbackEl.textContent = message;
    feedbackEl.classList.toggle('text-danger', isError);
    feedbackEl.classList.toggle('text-secondary', !isError);
    feedbackEl.hidden = false;
}

function applyVisibilityState(isPublic) {
    if (visibilityBtn) {
        visibilityBtn.textContent = isPublic ? '비공개' : '공개';
        visibilityBtn.className = `btn festival-detail-${isPublic ? 'private' : 'public'}`;
    }
    if (statusBadge) {
        statusBadge.textContent = isPublic ? '공개' : '비공개';
        statusBadge.className = `badge festival-detail-${isPublic ? 'visible' : 'hidden'}`;
    }
}

if (visibilityBtn) {
    visibilityBtn.addEventListener('click', function () {
        const url = this.dataset.url;
        if (!url) return;

        visibilityBtn.disabled = true;

        fetch(url, {
            method: 'PUT'
        })
            .then(async response => {
                if (!response.ok) {
                    throw new Error('서버 응답 에러: ' + response.status);
                }

                const contentType = response.headers.get('content-type') || '';
                if (contentType.includes('application/json')) {
                    return response.json();
                }
                return null;
            })
            .then(data => {
                let nextIsPublic;

                if (data && typeof data.status !== 'undefined') {
                    nextIsPublic = Number(data.status) === 1;
                } else {
                    const wasPrivateAction = (visibilityBtn.textContent.trim() === '비공개');
                    nextIsPublic = !wasPrivateAction;
                }

                applyVisibilityState(nextIsPublic);
                showFeedback(nextIsPublic ? '축제가 공개 상태로 변경되었습니다.' : '축제가 비공개 상태로 변경되었습니다.');
            })
            .catch(error => {
                console.error(error);
                showFeedback('상태 변경에 실패했습니다.', true);
                alert('상태 변경에 실패했습니다.');
            })
            .finally(() => {
                visibilityBtn.disabled = false;
            });
    });
}

// DTO에서 내려온 data-tag-color가 없을 때만 사용할 기본 태그 색상 맵
const festivalDetailTagColors = {
    '음악': '#FADADD', '먹거리': '#FFE0B2', '문화': '#FFF0AD',
    '전통문화': '#FFF0AD', '가족': '#E6DDD2', '친구': '#F2D9EB', '연인': '#F5DEDE'
};

function resolveContrastTextColor(hexColor) {
    const normalized = hexColor.trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(normalized)) {
        return '#212529';
    }
    return '#' + [1, 3, 5].map(function (offset) {
        return Math.round(parseInt(normalized.slice(offset, offset + 2), 16) * 0.3)
            .toString(16).padStart(2, '0');
    }).join('').toUpperCase();
}

function renderFestivalDetailTagColors() {
    document.querySelectorAll('.festival-detail-tag').forEach(function (badge) {
        const attrColor = badge.dataset.tagColor ? badge.dataset.tagColor.trim() : '';
        const mappedColor = festivalDetailTagColors[badge.textContent.trim()];
        const color = attrColor || mappedColor || '#E2E7ED';

        badge.style.setProperty('background-color', color, 'important');
        badge.style.setProperty('color', resolveContrastTextColor(color), 'important');
    });
}

function syncFestivalProgressClass() {
    const badge = document.querySelector('#festival-progress-status');
    if (!badge) return;

    const label = badge.textContent.trim();
    badge.classList.remove('festival-progress-upcoming', 'festival-progress-ongoing', 'festival-progress-ended');

    if (label === '예정') {
        badge.classList.add('festival-progress-upcoming');
    } else if (label === '진행중') {
        badge.classList.add('festival-progress-ongoing');
    } else if (label === '종료') {
        badge.classList.add('festival-progress-ended');
    }
}

function normalizeImageUrl(rawUrl) {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('//')) return `https:${trimmed}`;
    if (trimmed.startsWith('/')) return trimmed;
    return `https://${trimmed}`;
}

function showPosterFallback(imgEl, fallbackEl) {
    if (imgEl) {
        imgEl.removeAttribute('src');
        imgEl.classList.add('d-none');
    }
    if (fallbackEl) {
        fallbackEl.classList.remove('d-none');
    }
}

function renderFestivalImage() {
    const posterEl = document.querySelector('.festival-detail-poster');
    const imgEl = document.getElementById('festival-detail-image');
    const fallbackEl = document.getElementById('festival-poster-fallback');
    if (!posterEl) return;

    const normalizedUrl = normalizeImageUrl(posterEl.dataset.imageUrl);
    if (!normalizedUrl || !imgEl) {
        showPosterFallback(imgEl, fallbackEl);
        return;
    }

    imgEl.style.objectFit = 'contain';
    imgEl.addEventListener('error', function handleError() {
        imgEl.removeEventListener('error', handleError);
        showPosterFallback(imgEl, fallbackEl);
    });

    if (imgEl.getAttribute('src') !== normalizedUrl) {
        imgEl.setAttribute('src', normalizedUrl);
    }
}

renderFestivalDetailTagColors();
syncFestivalProgressClass();
renderFestivalImage();
