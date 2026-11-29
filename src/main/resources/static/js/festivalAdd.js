const TAG_TYPE_CODES = { genre: 0, target: 1 };
const TAG_PAGE_SIZE = 10;

const selectedFestivalTags = new Set();
const extraFestivalTags = new Map();
const tagCacheById = new Map();
const tagCacheByName = new Map();

const festivalTagDialog = document.querySelector('#festival-tag-dialog');
const festivalTagTabs = document.querySelector('#festival-tag-tabs');
const festivalTagSearch = document.querySelector('#festival-tag-search');
const festivalTagSearchBtn = document.querySelector('#festival-tag-search-btn');
const festivalTagOptions = document.querySelector('#festival-tag-options');
const festivalTagPagination = document.querySelector('#festival-tag-pagination ul');
const festivalTagContainer = document.querySelector('#festival-selected-tags');
const festivalGenre = document.querySelector('#festival-genre');
const festivalStartDate = document.querySelector('#festival-start-date');
const festivalEndDate = document.querySelector('#festival-end-date');

let festivalTagMode = 'tags'; // 'genre' | 'tags'
let activeTagTab = 'all';     // 'all' | 'genre' | 'target'
let currentTagPage = 1;
let isHydratingTags = false;

function isPositiveIntegerString(value) {
    if (value === null || value === undefined) return false;
    const trimmed = String(value).trim();
    return /^[1-9]\d*$/.test(trimmed);
}

function cacheTag(tag) {
    if (!tag) return;
    const numId = Number(tag.tagNumber);
    const hasValidId = tag.tagNumber != null && !Number.isNaN(numId) && numId > 0;
    const cleanName = tag.tagName ? String(tag.tagName).trim() : '';

    if (hasValidId) {
        tagCacheById.set(numId, {
            ...tag,
            tagNumber: numId,
            tagName: cleanName || String(numId)
        });
    }
    if (cleanName) {
        tagCacheByName.set(cleanName, {
            ...tag,
            tagNumber: hasValidId ? numId : null,
            tagName: cleanName
        });
    }
}

function hydrateCatalogCache() {
    document.querySelectorAll('#festival-tag-catalog [data-tag-name]').forEach(function (el) {
        const rawId = el.dataset.tagNumber;
        const parsedId = rawId !== undefined && rawId !== '' ? Number(rawId) : null;
        cacheTag({
            tagNumber: parsedId !== null && !Number.isNaN(parsedId) ? parsedId : null,
            tagName: (el.dataset.tagName || '').trim(),
            color: (el.dataset.tagColor || '').trim(),
            contents: (el.dataset.tagContents || '').trim(),
            status: el.dataset.tagStatus ? Number(el.dataset.tagStatus) : 1
        });
    });
}

function findTagByIdOrName(idOrName) {
    if (idOrName === null || idOrName === undefined || String(idOrName).trim() === '') return null;
    const trimmed = String(idOrName).trim();
    if (isPositiveIntegerString(trimmed)) {
        const numId = Number(trimmed);
        if (tagCacheById.has(numId)) return tagCacheById.get(numId);
        if (extraFestivalTags.has(numId)) return extraFestivalTags.get(numId);
    }
    if (tagCacheByName.has(trimmed)) return tagCacheByName.get(trimmed);
    for (const extraTag of extraFestivalTags.values()) {
        if (extraTag.tagName === trimmed) return extraTag;
    }
    return null;
}

async function lookupTagByNameFromApi(tagName) {
    const cleanName = String(tagName || '').trim();
    if (!cleanName) return null;

    const cached = tagCacheByName.get(cleanName);
    if (cached && cached.tagNumber != null && cached.tagNumber > 0) {
        return cached;
    }

    try {
        const params = new URLSearchParams({
            page: '1',
            pageSize: '20',
            searchBy: 'tagName',
            keyword: cleanName
        });
        const response = await fetch('/admin/tags?' + params.toString());
        if (!response.ok) return null;
        const result = await response.json();
        const list = Array.isArray(result.list) ? result.list : [];
        list.forEach(cacheTag);

        const exact = list.find(function (item) {
            return String(item.tagName || '').trim() === cleanName;
        });
        return exact || list[0] || null;
    } catch (_) {
        return null;
    }
}

async function hydrateExistingFestivalTags() {
    const initialSpans = Array.from(document.querySelectorAll('#festival-initial-tags span'));
    for (let index = 0; index < initialSpans.length; index += 1) {
        const el = initialSpans[index];
        const rawName = (el.dataset.tagName || '').trim();
        const rawColor = (el.dataset.tagColor || '').trim();
        if (!rawName) continue;

        let matched = findTagByIdOrName(rawName);
        if (!matched || !matched.tagNumber || matched.tagNumber <= 0) {
            matched = await lookupTagByNameFromApi(rawName);
        }

        if (matched && matched.tagNumber != null && Number(matched.tagNumber) > 0) {
            selectedFestivalTags.add(Number(matched.tagNumber));
            continue;
        }

        const fallbackId = -(index + 1);
        extraFestivalTags.set(fallbackId, {
            tagNumber: fallbackId,
            tagName: rawName,
            color: rawColor,
            contents: '',
            status: 1
        });
        selectedFestivalTags.add(fallbackId);
    }
    renderSelectedFestivalTags();
}

async function hydrateInitialFestivalGenre() {
    const rawValue = (festivalGenre.value || '').trim();
    if (!rawValue) {
        renderSelectedFestivalGenre();
        return;
    }
    if (!isPositiveIntegerString(rawValue)) {
        const matched = await lookupTagByNameFromApi(rawValue);
        if (matched && matched.tagNumber != null && Number(matched.tagNumber) > 0) {
            festivalGenre.value = String(matched.tagNumber);
        }
    }
    renderSelectedFestivalGenre();
}

function normalizeHexColor(rawColor) {
    if (!rawColor) return '';
    const trimmed = String(rawColor).trim();
    const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    return /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(withHash) ? withHash.toUpperCase() : '';
}

function renderSelectedFestivalGenre() {
    const container = document.querySelector('#festival-selected-genre');
    container.replaceChildren();
    const rawValue = (festivalGenre.value || '').trim();
    if (!rawValue) {
        const empty = document.createElement('span');
        empty.className = 'small text-secondary';
        empty.textContent = '대표 축제 장르를 선택하세요.';
        container.append(empty);
        return;
    }

    const selectedTag = findTagByIdOrName(rawValue);
    const displayLabel = selectedTag ? selectedTag.tagName : rawValue;
    if (selectedTag && selectedTag.tagNumber != null && Number(selectedTag.tagNumber) > 0) {
        festivalGenre.value = String(selectedTag.tagNumber);
    }

    const chip = document.createElement('span');
    chip.className = 'festival-selected-tag';
    const label = document.createElement('span');
    label.textContent = displayLabel;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', '대표 축제 장르 제거');
    remove.addEventListener('click', function () {
        festivalGenre.value = '';
        renderSelectedFestivalGenre();
        document.querySelector('#festival-genre-open').focus();
    });
    chip.append(label, remove);
    container.append(chip);
}

function setActiveTagTab(tabKey) {
    activeTagTab = tabKey;
    currentTagPage = 1;
    const tabButtons = document.querySelectorAll('#festival-tag-tabs [data-tag-tab]');
    tabButtons.forEach(function (btn) {
        const active = btn.dataset.tagTab === tabKey;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
        if (active) {
            document.querySelector('#festival-tag-list-heading').textContent = btn.textContent.trim() + ' 목록';
        }
    });
}

function getEffectiveFilterByTagType() {
    if (festivalTagMode === 'genre') {
        return TAG_TYPE_CODES.genre; // 0: 축제 장르
    }
    if (activeTagTab === 'genre') {
        return TAG_TYPE_CODES.genre; // 0: 축제 장르
    }
    if (activeTagTab === 'target') {
        return TAG_TYPE_CODES.target; // 1: 추천 대상
    }
    return null; // all
}

function openFestivalTagDialog(mode) {
    festivalTagMode = mode;
    festivalTagSearch.value = '';
    currentTagPage = 1;

    const isGenreMode = mode === 'genre';
    document.querySelector('#festival-tag-dialog-title').textContent = isGenreMode ? '대표 축제 장르 선택' : '태그 추가';
    document.querySelector('#festival-tag-close').setAttribute('aria-label', isGenreMode ? '대표 축제 장르 선택 닫기' : '태그 추가 닫기');

    if (festivalTagTabs) {
        festivalTagTabs.hidden = isGenreMode;
    }

    if (isGenreMode) {
        activeTagTab = 'genre';
        document.querySelector('#festival-tag-list-heading').textContent = '축제 장르 태그 목록';
    } else {
        setActiveTagTab('all');
    }

    festivalTagDialog.showModal();
    loadModalTags(1);
}

function renderFestivalTagPagination(totalPages, currentPage) {
    if (!festivalTagPagination) return;
    festivalTagPagination.replaceChildren();

    if (!totalPages || totalPages <= 1) {
        return;
    }

    function createPageItem(label, targetPage, disabled, active) {
        const li = document.createElement('li');
        li.className = 'page-item';
        if (disabled) li.classList.add('disabled');
        if (active) li.classList.add('active');

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'page-link';
        button.textContent = label;
        if (active) {
            button.setAttribute('aria-current', 'page');
        }
        button.disabled = disabled;
        button.addEventListener('click', function () {
            if (disabled || targetPage === currentPage) return;
            loadModalTags(targetPage);
        });

        li.append(button);
        return li;
    }

    festivalTagPagination.append(createPageItem('이전', Math.max(1, currentPage - 1), currentPage <= 1, false));

    for (let page = 1; page <= totalPages; page += 1) {
        festivalTagPagination.append(createPageItem(String(page), page, false, page === currentPage));
    }

    festivalTagPagination.append(createPageItem('다음', Math.min(totalPages, currentPage + 1), currentPage >= totalPages, false));
}

function renderFestivalTagRows(tags, resultInfo) {
    festivalTagOptions.replaceChildren();

    tags.forEach(function (tag) {
        cacheTag(tag);
        const tagId = Number(tag.tagNumber);
        const row = document.createElement('tr');

        const nameCell = document.createElement('td');
        const hex = normalizeHexColor(tag.color);
        const nameBadge = document.createElement('span');
        nameBadge.className = 'badge rounded-pill text-dark px-3 py-2';
        nameBadge.textContent = tag.tagName;
        if (hex) {
            nameBadge.style.backgroundColor = hex;
        } else {
            nameBadge.classList.add('bg-light', 'border');
        }
        nameCell.append(nameBadge);
        row.append(nameCell);

        const descCell = document.createElement('td');
        descCell.textContent = tag.contents || '';
        row.append(descCell);

        const actions = document.createElement('td');
        actions.className = 'text-end';
        const button = document.createElement('button');
        const selected = festivalTagMode === 'genre'
            ? festivalGenre.value === String(tagId)
            : selectedFestivalTags.has(tagId);
        button.type = 'button';
        button.className = 'btn btn-outline-primary btn-sm';
        button.textContent = selected ? '선택됨' : '선택';
        button.disabled = selected;
        button.setAttribute('aria-label', `${tag.tagName} 태그 ${selected ? '선택됨' : '선택'}`);
        button.addEventListener('click', function () {
            if (festivalTagMode === 'genre') {
                festivalGenre.value = String(tagId);
                renderSelectedFestivalGenre();
                festivalTagDialog.close();
                return;
            }
            selectedFestivalTags.add(tagId);
            renderSelectedFestivalTags();
            renderFestivalTagRows(tags, resultInfo);
            festivalTagSearch.focus();
        });
        actions.append(button);
        row.append(actions);

        festivalTagOptions.append(row);
    });

    const totalCount = resultInfo.total ?? tags.length;
    const pageNum = resultInfo.pageNum ?? currentTagPage;
    const totalPages = resultInfo.pages ?? Math.max(1, Math.ceil(totalCount / TAG_PAGE_SIZE));

    renderFestivalTagPagination(totalPages, pageNum);

    document.querySelector('#festival-tag-feedback').textContent = !tags.length
        ? '검색 결과가 없습니다.'
        : festivalTagMode === 'genre'
            ? `검색 결과 ${totalCount}건 (${pageNum}/${totalPages}페이지) · 대표 장르는 하나만 선택할 수 있습니다.`
            : `검색 결과 ${totalCount}건 (${pageNum}/${totalPages}페이지) · 선택한 태그 ${selectedFestivalTags.size}개`;
}

async function loadModalTags(page = 1) {
    currentTagPage = page;
    const params = new URLSearchParams();
    params.set('page', String(currentTagPage));
    params.set('pageSize', String(TAG_PAGE_SIZE));
    params.set('filterByStatus', '1');

    const filterType = getEffectiveFilterByTagType();
    if (filterType !== null && filterType !== undefined) {
        params.set('filterByTagType', String(filterType));
    }

    const keyword = festivalTagSearch.value.trim();
    if (keyword) {
        params.set('searchBy', 'tagName');
        params.set('keyword', keyword);
    }

    try {
        const response = await fetch('/admin/tags?' + params.toString());
        if (!response.ok) {
            throw new Error('태그 목록 조회에 실패했습니다.');
        }
        const result = await response.json();
        const list = Array.isArray(result.list) ? result.list : [];
        renderFestivalTagRows(list, result);
    } catch (error) {
        festivalTagOptions.replaceChildren();
        renderFestivalTagPagination(0, 1);
        document.querySelector('#festival-tag-feedback').textContent = error.message || '태그 목록을 불러오지 못했습니다.';
    }
}

function renderSelectedFestivalTags() {
    festivalTagContainer.replaceChildren();
    if (!selectedFestivalTags.size) {
        const empty = document.createElement('span');
        empty.className = 'small text-secondary';
        empty.textContent = '선택한 태그가 없습니다.';
        festivalTagContainer.append(empty);
        return;
    }

    Array.from(selectedFestivalTags).forEach(function (tagId) {
        const tag = findTagByIdOrName(tagId);
        const labelText = tag ? tag.tagName : String(tagId);

        const chip = document.createElement('span');
        chip.className = 'festival-selected-tag';
        const label = document.createElement('span');
        label.textContent = labelText;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `${labelText} 태그 제거`);
        remove.addEventListener('click', function () {
            selectedFestivalTags.delete(tagId);
            renderSelectedFestivalTags();
            if (festivalTagDialog.open) {
                loadModalTags(currentTagPage);
            }
            document.querySelector('#festival-tag-open').focus();
        });
        chip.append(label, remove);
        festivalTagContainer.append(chip);
    });
}

document.querySelectorAll('#festival-tag-tabs [data-tag-tab]').forEach(function (tabBtn) {
    tabBtn.addEventListener('click', function () {
        setActiveTagTab(tabBtn.dataset.tagTab);
        loadModalTags(1);
    });
});

document.querySelector('#festival-tag-open').addEventListener('click', function () { openFestivalTagDialog('tags'); });
document.querySelector('#festival-genre-open').addEventListener('click', function () { openFestivalTagDialog('genre'); });
document.querySelector('#festival-tag-close').addEventListener('click', function () { festivalTagDialog.close(); });
festivalTagSearch.addEventListener('input', function () {
    loadModalTags(1);
});
festivalTagSearchBtn.addEventListener('click', function () {
    loadModalTags(1);
});

let festivalPreviewUrl = null;
const festivalImagePreview = document.querySelector('#festival-image-preview');
const festivalImagePlaceholder = document.querySelector('#festival-image-placeholder');
const festivalImageFeedback = document.querySelector('#festival-image-feedback');
const existingFestivalImageUrl = festivalImagePreview ? (festivalImagePreview.dataset.existingImage || '').trim() : '';

function hydrateExistingFestivalImage() {
    if (!festivalImagePreview || !festivalImagePlaceholder) return;
    if (!existingFestivalImageUrl) {
        festivalImagePreview.hidden = true;
        festivalImagePreview.removeAttribute('src');
        festivalImagePlaceholder.hidden = false;
        return;
    }
    festivalImagePreview.src = existingFestivalImageUrl;
    festivalImagePreview.hidden = false;
    festivalImagePlaceholder.hidden = true;
    if (festivalImageFeedback) {
        festivalImageFeedback.textContent = '현재 등록된 이미지';
    }
}

document.querySelector('#festival-image').addEventListener('change', function (event) {
    const file = event.target.files[0];
    if (festivalPreviewUrl) URL.revokeObjectURL(festivalPreviewUrl);
    festivalPreviewUrl = null;
    festivalImagePreview.hidden = true;
    festivalImagePreview.removeAttribute('src');
    festivalImagePlaceholder.hidden = false;
    festivalImageFeedback.textContent = '';

    if (!file) {
        hydrateExistingFestivalImage();
        return;
    }
    if (!file.type.startsWith('image/')) {
        event.target.value = '';
        hydrateExistingFestivalImage();
        festivalImageFeedback.textContent = '이미지 파일을 선택해 주세요.';
        return;
    }
    festivalPreviewUrl = URL.createObjectURL(file);
    festivalImagePreview.src = festivalPreviewUrl;
    festivalImagePreview.hidden = false;
    festivalImagePlaceholder.hidden = true;
    festivalImageFeedback.textContent = file.name;
});
window.addEventListener('pagehide', function () { if (festivalPreviewUrl) URL.revokeObjectURL(festivalPreviewUrl); });

function validateFestivalDates() {
    festivalEndDate.min = festivalStartDate.value;
    festivalEndDate.setCustomValidity(
        festivalStartDate.value && festivalEndDate.value && festivalEndDate.value < festivalStartDate.value
            ? '종료일은 시작일 이후로 선택해 주세요.'
            : ''
    );
}
festivalStartDate.addEventListener('input', validateFestivalDates);
festivalEndDate.addEventListener('input', validateFestivalDates);

async function resolveMainTagId() {
    const rawValue = (festivalGenre.value || '').trim();
    if (!rawValue) return null;

    if (isPositiveIntegerString(rawValue)) {
        return String(Number(rawValue));
    }

    const matched = findTagByIdOrName(rawValue) || await lookupTagByNameFromApi(rawValue);
    if (matched && matched.tagNumber != null && Number(matched.tagNumber) > 0) {
        const resolvedId = String(Number(matched.tagNumber));
        festivalGenre.value = resolvedId;
        renderSelectedFestivalGenre();
        return resolvedId;
    }

    return null;
}

async function buildFestivalRequestPayload() {
    const form = document.querySelector('#festival-add-form');
    const festivalNumber = form ? form.dataset.festivalNumber : '';
    const title = document.querySelector('#festival-name').value.trim();
    const address = document.querySelector('#festival-place').value.trim();
    const contents = document.querySelector('#festival-description').value;
    const imageInput = document.querySelector('#festival-image');
    const selectedFileName = imageInput.files && imageInput.files[0] ? imageInput.files[0].name : null;

    const mainTagValue = await resolveMainTagId();

    const addTagIds = Array.from(selectedFestivalTags)
        .filter(function (id) { return Number.isInteger(Number(id)) && Number(id) > 0; })
        .map(function (id) { return String(Number(id)); });

    return {
        festivalNumber: festivalNumber || null,
        mainTag: mainTagValue,
        festivalName: title,
        startDate: festivalStartDate.value || '',
        endDate: festivalEndDate.value || '',
        progressStatus: 1,
        address: address,
        contents: contents,
        imageUrl: selectedFileName || existingFestivalImageUrl || null,
        addTag: addTagIds
    };
}

async function findCreatedFestivalNumberFromList(festivalName) {
    const targetName = String(festivalName || '').trim();
    if (!targetName) return null;

    try {
        const params = new URLSearchParams({
            page: '1',
            pageSize: '20',
            searchBy: 'festivalName',
            keyword: targetName
        });
        const res = await fetch('/admin/festivals?' + params.toString());
        if (!res.ok) return null;

        const data = await res.json();
        const list = Array.isArray(data)
            ? data
            : (Array.isArray(data && data.list) ? data.list : []);

        if (!list.length) return null;

        const exactMatches = list.filter(function (item) {
            return String((item && (item.festivalName || item.title)) || '').trim() === targetName;
        });
        const candidates = exactMatches.length ? exactMatches : list;

        let bestId = null;
        candidates.forEach(function (item) {
            const rawId = item ? (item.festivalNumber ?? item.id) : null;
            if (rawId != null && isPositiveIntegerString(rawId)) {
                const numId = Number(rawId);
                if (bestId === null || numId > bestId) {
                    bestId = numId;
                }
            }
        });

        return bestId !== null ? String(bestId) : null;
    } catch (_) {
        return null;
    }
}

async function resolveSavedFestivalNumber(response, isEdit, payload) {
    if (isEdit && payload.festivalNumber) {
        return String(payload.festivalNumber).trim();
    }

    const locationHeader = response.headers.get('location') || response.headers.get('Location') || '';
    const locationMatch = locationHeader.match(/(\d+)(?:\/)?$/);
    if (locationMatch && isPositiveIntegerString(locationMatch[1])) {
        return locationMatch[1];
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        const data = await response.json().catch(function () { return null; });
        const candidate = data && (
            data.festivalNumber
            || data.id
            || (data.data && (data.data.festivalNumber || data.data.id))
        );
        if (candidate != null && isPositiveIntegerString(candidate)) {
            return String(candidate).trim();
        }
    } else {
        const text = (await response.text().catch(function () { return ''; })).trim();
        if (isPositiveIntegerString(text)) {
            return text;
        }
    }

    return await findCreatedFestivalNumberFromList(payload.festivalName);
}

document.querySelector('#festival-add-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    if (isHydratingTags) return;

    const titleInput = document.querySelector('#festival-name');
    const placeInput = document.querySelector('#festival-place');
    const feedback = document.querySelector('#festival-save-feedback');
    const submitButton = event.currentTarget.querySelector('button[type="submit"]');

    [titleInput, placeInput].forEach(function (input) { input.value = input.value.trim(); });
    validateFestivalDates();

    if (!(festivalGenre.value || '').trim()) {
        feedback.textContent = '대표 축제 장르를 선택해 주세요.';
        feedback.hidden = false;
        document.querySelector('#festival-genre-open').focus();
        return;
    }
    if (!event.currentTarget.reportValidity()) return;

    const payload = await buildFestivalRequestPayload();
    if (!isPositiveIntegerString(payload.mainTag)) {
        feedback.textContent = '대표 축제 장르 번호를 확인할 수 없습니다. 대표 축제 장르를 다시 선택해 주세요.';
        feedback.hidden = false;
        document.querySelector('#festival-genre-open').focus();
        return;
    }

    const isEdit = event.currentTarget.dataset.isEdit === 'true';
    const requestUrl = isEdit && payload.festivalNumber
        ? `/admin/festivalSet/${payload.festivalNumber}`
        : '/admin/festivals';
    const requestMethod = isEdit && payload.festivalNumber ? 'PUT' : 'POST';

    try {
        if (submitButton) submitButton.disabled = true;
        feedback.textContent = '저장 중입니다...';
        feedback.hidden = false;

        const response = await fetch(requestUrl, {
            method: requestMethod,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(`저장 실패 (HTTP ${response.status})`);
        }

        const targetFestivalNumber = await resolveSavedFestivalNumber(response, isEdit, payload);
        window.location.href = targetFestivalNumber
            ? `/admin/festivalDetailView/${targetFestivalNumber}`
            : '/admin/festivalsView';
    } catch (error) {
        feedback.textContent = error.message || '저장 중 오류가 발생했습니다.';
        feedback.hidden = false;
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});

async function initFestivalForm() {
    isHydratingTags = true;
    try {
        hydrateCatalogCache();
        hydrateExistingFestivalImage();
        renderSelectedFestivalGenre();
        renderSelectedFestivalTags();
        await Promise.all([
            hydrateInitialFestivalGenre(),
            hydrateExistingFestivalTags()
        ]);
    } finally {
        isHydratingTags = false;
    }
}

initFestivalForm();