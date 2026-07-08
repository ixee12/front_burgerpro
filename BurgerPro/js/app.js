/* ================================================================
 *  ЛОГИКА ПРИЛОЖЕНИЯ (API + КОРЗИНА)
 * ================================================================ */

// ---------- Конфигурация ----------
const categoryMap = {
    'burger': 'Бургеры',
    'snack': 'Закуски',
    'drink': 'Напитки',
    'sauce': 'Соусы'
};

const BASE_URL = 'http://localhost:8080';
const CAFE_ID = 1;       
const CLIENT_ID = 1;     

// ---------- Состояние ----------
let menuItems = [];          
let categories = [];         
let currentFilter = 'all';
let cart = [];              

// ---------- Кэш DOM ----------
const $ = (sel) => document.querySelector(sel);
const menuGrid     = $('#menuGrid');
const filtersEl    = $('#filters');
const cartToggle   = $('#cartToggle');
const cartOverlay  = $('#cartOverlay');
const cartSidebar  = $('#cartSidebar');
const cartClose    = $('#cartClose');
const cartBody     = $('#cartBody');
const cartBadge    = $('#cartBadge');
const cartTotalEl  = $('#cartTotal');
const checkoutBtn  = $('#checkoutBtn');
const orderForm    = $('#orderForm');
const formBack     = $('#formBack');
const formSubmit   = $('#formSubmit');
const cartFooter   = $('#cartFooter');
const modalOverlay = $('#modalOverlay');
const modalDetails = $('#modalDetails');
const modalClose   = $('#modalClose');
const toastContainer = $('#toastContainer');
const headerEl     = $('#header');

// ---------- Вспомогательные функции ----------
function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function showToast(message, isError = false) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i class="fa-solid ${isError ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i> ${escapeHTML(message)}`;
    toastContainer.appendChild(toast);
    setTimeout(() => { if (toast.parentNode) toast.remove(); }, 3200);
}

function shakeField(selector) {
    const el = $(selector);
    el.style.borderColor = 'var(--red)';
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = 'shake 0.4s ease';
    el.addEventListener('input', function handler() {
        el.style.borderColor = '';
        el.style.animation = '';
        el.removeEventListener('input', handler);
    });
}

// Добавляем анимацию тряски (если её нет в style.css)
if (!document.querySelector('#shakeStyle')) {
    const style = document.createElement('style');
    style.id = 'shakeStyle';
    style.textContent = `
        @keyframes shake {
            0%, 100% { transform: translateX(0); }
            20% { transform: translateX(-6px); }
            40% { transform: translateX(6px); }
            60% { transform: translateX(-4px); }
            80% { transform: translateX(4px); }
        }
    `;
    document.head.appendChild(style);
}

// ---------- Загрузка меню с сервера ----------
async function fetchMenu() {
    try {
        const response = await fetch(`${BASE_URL}/api/menu/${CAFE_ID}`);
        if (!response.ok) {
            throw new Error(`Сервер вернул ${response.status}`);
        }
        const data = await response.json();
        const flatItems = [];
        const cats = [];
        for (const [category, items] of Object.entries(data)) {
            cats.push(category);
            for (const item of items) {
                flatItems.push({
                    id: item.id,
                    name: item.name,
                    price: item.price,
                    image: item.image || 'images/placeholder.png',
                    category: category,
                    desc: ''
                });
            }
        }
        menuItems = flatItems;
        categories = cats;
        return { menuItems, categories };
    } catch (err) {
        showToast(`Ошибка загрузки меню: ${err.message}`, true);
        throw err;
    }
}

// ---------- Рендеринг ----------
function renderFilters() {
    let html = `<button class="filter-btn active" data-filter="all">Все</button>`;
    categories.forEach(cat => {
        const displayName = categoryMap[cat] || cat; // если нет в словаре, оставляем как есть
        html += `<button class="filter-btn" data-filter="${escapeHTML(cat)}">${escapeHTML(displayName)}</button>`;
    });
    filtersEl.innerHTML = html;

    filtersEl.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            currentFilter = this.dataset.filter;
            filtersEl.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            renderMenu();
        });
    });
}

function renderMenu() {
    const filtered = currentFilter === 'all'
        ? menuItems
        : menuItems.filter(item => item.category === currentFilter);

    if (filtered.length === 0) {
        menuGrid.innerHTML = `<p style="grid-column:1/-1; text-align:center; color:var(--text-muted);">Нет блюд в этой категории</p>`;
        return;
    }

    menuGrid.innerHTML = filtered.map(item => `
        <article class="menu-card" data-id="${item.id}">
            <span class="card-category">${categoryMap[item.category] || item.category}</span>
            <div class="card-image-wrap">
                <img class="card-image" src="${item.image || 'images/placeholder.png'}" alt="${escapeHTML(item.name)}" loading="lazy" onerror="this.src='images/placeholder.png'">
            </div>
            <div class="card-body">
                <h3 class="card-name">${escapeHTML(item.name)}</h3>
                <p class="card-desc">${escapeHTML(item.desc) || 'Сочное блюдо для настоящих гурманов'}</p>
                <div class="card-footer">
                    <span class="card-price"><small>₽</small> ${item.price}</span>
                    <button class="add-btn" onclick="addToCart(${item.id})" aria-label="Добавить ${escapeHTML(item.name)} в корзину">
                        <i class="fa-solid fa-plus"></i> Добавить
                    </button>
                </div>
            </div>
        </article>
    `).join('');

    const cards = menuGrid.querySelectorAll('.menu-card');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    cards.forEach((card, i) => {
        card.style.transitionDelay = `${i * 70}ms`;
        observer.observe(card);
    });
}

// ---------- Корзина ----------
function addToCart(id) {
    const item = menuItems.find(m => m.id === id);
    if (!item) return;

    const existing = cart.find(c => c.id === id);
    if (existing) {
        existing.qty++;
    } else {
        cart.push({ ...item, qty: 1 });
    }

    const card = menuGrid.querySelector(`[data-id="${id}"]`);
    if (card) {
        card.classList.remove('added');
        void card.offsetWidth;
        card.classList.add('added');
    }

    updateCartUI();
    showToast(`${item.name} добавлен`);
}

function changeQty(id, delta) {
    const item = cart.find(c => c.id === id);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
        cart = cart.filter(c => c.id !== id);
    }
    updateCartUI();
}

function removeFromCart(id) {
    const item = cart.find(c => c.id === id);
    cart = cart.filter(c => c.id !== id);
    updateCartUI();
    if (item) showToast(`${item.name} удалён`);
}

function updateCartUI() {
    const totalItems = cart.reduce((s, c) => s + c.qty, 0);
    const totalPrice = cart.reduce((s, c) => s + c.price * c.qty, 0);

    cartBadge.textContent = totalItems;
    cartBadge.classList.toggle('visible', totalItems > 0);
    cartTotalEl.innerHTML = `<small>₽</small> ${totalPrice}`;
    checkoutBtn.disabled = cart.length === 0;

    if (cart.length === 0) {
        cartBody.innerHTML = `
            <div class="cart-empty">
                <i class="fa-solid fa-bag-shopping"></i>
                <p>Корзина пуста</p>
            </div>`;
    } else {
        cartBody.innerHTML = cart.map(item => `
            <div class="cart-item">
                <img class="cart-item-img" src="${item.image || 'images/placeholder.png'}" alt="${escapeHTML(item.name)}" onerror="this.src='images/placeholder.png'">
                <div class="cart-item-info">
                    <div class="cart-item-name">${escapeHTML(item.name)}</div>
                    <div class="cart-item-price">${item.price * item.qty} ₽</div>
                </div>
                <div class="cart-item-controls">
                    <button class="qty-btn" onclick="changeQty(${item.id}, -1)" aria-label="Уменьшить"><i class="fa-solid fa-minus"></i></button>
                    <span class="qty-value">${item.qty}</span>
                    <button class="qty-btn" onclick="changeQty(${item.id}, 1)" aria-label="Увеличить"><i class="fa-solid fa-plus"></i></button>
                    <button class="remove-btn" onclick="removeFromCart(${item.id})" aria-label="Удалить ${escapeHTML(item.name)}"><i class="fa-solid fa-trash-can"></i></button>
                </div>
            </div>`).join('');
    }
}

// ---------- Открытие/закрытие корзины ----------
function openCart() {
    cartOverlay.classList.add('open');
    cartSidebar.classList.add('open');
    cartOverlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
}
function closeCart() {
    cartOverlay.classList.remove('open');
    cartSidebar.classList.remove('open');
    cartOverlay.setAttribute('aria-hidden', 'true');
    orderForm.classList.remove('visible');
    cartBody.style.display = '';
    cartFooter.style.display = '';
    document.body.style.overflow = '';
}

cartToggle.addEventListener('click', openCart);
cartOverlay.addEventListener('click', closeCart);
cartClose.addEventListener('click', closeCart);

checkoutBtn.addEventListener('click', () => {
    if (cart.length === 0) return;
    cartBody.style.display = 'none';
    cartFooter.style.display = 'none';
    orderForm.classList.add('visible');
    setTimeout(() => $('#fname').focus(), 350);
});

formBack.addEventListener('click', () => {
    orderForm.classList.remove('visible');
    cartBody.style.display = '';
    cartFooter.style.display = '';
});

// ---------- Отправка заказа ----------
formSubmit.addEventListener('click', async () => {
    const name    = $('#fname').value.trim();
    const phone   = $('#fphone').value.trim();
    const address = $('#faddress').value.trim();
    const comment = $('#fcomment').value.trim();

    if (!name) { shakeField('#fname'); showToast('Укажите ваше имя', true); return; }
    if (!phone) { shakeField('#fphone'); showToast('Укажите номер телефона', true); return; }
    if (!address) { shakeField('#faddress'); showToast('Укажите адрес доставки', true); return; }

    const positions = [];
    cart.forEach(item => {
        for (let i = 0; i < item.qty; i++) {
            positions.push(item.id);
        }
    });

    const payload = {
        cafe_id: CAFE_ID,
        client_id: CLIENT_ID,
        positions: positions
    };

    try {
        const response = await fetch(`${BASE_URL}/api/orders`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(text || `Ошибка ${response.status}`);
        }

        const data = await response.json();
        const total = cart.reduce((s, c) => s + c.price * c.qty, 0);
        const itemsList = cart
            .map(c => `<p>${escapeHTML(c.name)} &times; ${c.qty} — <strong>${c.price * c.qty} ₽</strong></p>`)
            .join('');

        modalDetails.innerHTML = `
            <p><strong>Имя:</strong> ${escapeHTML(name)}</p>
            <p><strong>Телефон:</strong> ${escapeHTML(phone)}</p>
            <p><strong>Адрес:</strong> ${escapeHTML(address)}</p>
            ${comment ? `<p><strong>Комментарий:</strong> ${escapeHTML(comment)}</p>` : ''}
            <hr>
            <p style="font-weight:800;margin-bottom:6px;">Состав заказа:</p>
            ${itemsList}
            <hr>
            <p><strong style="font-size:16px;">Итого: ${total} ₽</strong></p>
            <p style="font-size:12px; color:var(--text-muted); margin-top:8px;">Номер заказа: #${data.order_id}</p>
        `;

        closeCart();
        modalOverlay.classList.add('open');
        modalOverlay.setAttribute('aria-hidden', 'false');

        cart = [];
        updateCartUI();
        $('#fname').value = '';
        $('#fphone').value = '';
        $('#faddress').value = '';
        $('#fcomment').value = '';

    } catch (err) {
        showToast(`Ошибка при отправке заказа: ${err.message}`, true);
    }
});

// ---------- Закрытие модалки ----------
modalClose.addEventListener('click', () => {
    modalOverlay.classList.remove('open');
    modalOverlay.setAttribute('aria-hidden', 'true');
});
modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) {
        modalOverlay.classList.remove('open');
        modalOverlay.setAttribute('aria-hidden', 'true');
    }
});

// ---------- Закрытие по Escape ----------
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (modalOverlay.classList.contains('open')) {
            modalOverlay.classList.remove('open');
            modalOverlay.setAttribute('aria-hidden', 'true');
        } else if (cartSidebar.classList.contains('open')) {
            closeCart();
        }
    }
});

// ---------- Эффект шапки ----------
window.addEventListener('scroll', () => {
    headerEl.classList.toggle('scrolled', window.scrollY > 10);
}, { passive: true });

// ---------- Инициализация ----------
async function init() {
    try {
        await fetchMenu();
        renderFilters();
        renderMenu();
        updateCartUI();
    } catch (err) {
        menuGrid.innerHTML = `<p style="grid-column:1/-1; text-align:center; color:var(--red);">Не удалось загрузить меню. Проверьте, запущен ли сервер.</p>`;
    }
}

init();