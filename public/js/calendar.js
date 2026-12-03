function initDatepicker(container, onChange) {
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
    const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const LABEL = { days: 'month', months: 'year', years: 'decade' };

    let view = new Date();
    view.setDate(1);
    let selected = null;
    let mode = 'days';

    const header = document.createElement('div');
    header.className = 'calendar-header';
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'icon-btn';
    prev.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const title = document.createElement('span');
    title.className = 'calendar-title';
    title.type = 'button';
    title.addEventListener('click', () => {
        if (mode === 'days') mode = 'months';
        else if (mode === 'months') mode = 'years';
        render();
    });
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'icon-btn';
    next.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    header.append(prev, title, next);

    const dowRow = document.createElement('div');
    dowRow.className = 'calendar-grid';
    for (const d of DOW) {
        const cell = document.createElement('span');
        cell.className = 'calendar-dow';
        cell.textContent = d;
        dowRow.append(cell);
    }

    const grid = document.createElement('div');
    grid.className = 'calendar-grid';

    container.append(header, dowRow, grid);

    function shift() {
        if (mode === 'days') view.setMonth(view.getMonth() - 1);
        else if (mode === 'months') view.setFullYear(view.getFullYear() - 1);
        else view.setFullYear(view.getFullYear() - 10);
        render();
    }
    function shift(dir) {
        if (mode === 'days') view.setMonth(view.getMonth() + dir);
        else if (mode === 'months') view.setFullYear(view.getFullYear() + dir);
        else view.setFullYear(view.getFullYear() + 10 * dir);
        render();
    }
    prev.addEventListener('click', () => shift(-1));
    next.addEventListener('click', () => shift(1));

    function iso(cell) {
        return `${cell.getFullYear()}-${String(cell.getMonth() + 1).padStart(2, '0')}-${String(cell.getDate()).padStart(2, '0')}`;
    }

    function cellBtn(content) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'day-btn';
        btn.textContent = content;
        return btn;
    }

    function render() {
        const y = view.getFullYear(), m = view.getMonth();
        const today = new Date();
        const decade = Math.floor(y / 10) * 10;

        title.classList.toggle('zoom-out', mode !== 'days');
        prev.setAttribute('aria-label', `Previous ${LABEL[mode]}`);
        next.setAttribute('aria-label', `Next ${LABEL[mode]}`);
        dowRow.style.display = '';
        grid.classList.remove('grid-months', 'grid-years');
        grid.innerHTML = '';

        if (mode === 'days') {
            title.textContent = `${MONTHS[m]} ${y}`;
            const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
            const daysInMonth = new Date(y, m + 1, 0).getDate();

            for (let i = 0; i < firstDow; i++) {
                grid.insertAdjacentHTML('beforeend', '<span class="day-btn muted"></span>');
            }
            for (let d = 1; d <= daysInMonth; d++) {
                const btn = cellBtn(d);
                const cellDate = new Date(y, m, d);
                if (cellDate.toDateString() === today.toDateString()) btn.classList.add('today');
                if (selected && cellDate.toDateString() === selected.toDateString()) btn.classList.add('selected');
                btn.addEventListener('click', () => {
                    selected = cellDate;
                    render();
                    onChange(iso(cellDate));
                });
                grid.append(btn);
            }
        } else if (mode === 'months') {
            title.textContent = String(y);
            grid.classList.add('grid-months');
            for (let i = 0; i < 12; i++) {
                const btn = cellBtn(MONTHS[i].slice(0, 3));
                if (today.getFullYear() === y && today.getMonth() === i) btn.classList.add('today');
                if (selected && selected.getFullYear() === y && selected.getMonth() === i) btn.classList.add('selected');
                btn.addEventListener('click', () => {
                    view = new Date(y, i, 1);
                    mode = 'days';
                    render();
                });
                grid.append(btn);
            }
        } else {
            title.textContent = `${decade}–${decade + 9}`;
            grid.classList.add('grid-years');
            for (let gy = decade - 1; gy <= decade + 10; gy++) {
                const btn = cellBtn(gy);
                if (gy === today.getFullYear()) btn.classList.add('today');
                if (selected && selected.getFullYear() === gy) btn.classList.add('selected');
                if (gy === decade - 1 || gy === decade + 10) btn.classList.add('neighbor');
                btn.addEventListener('click', () => {
                    view = new Date(gy, 0, 1);
                    mode = 'months';
                    render();
                });
                grid.append(btn);
            }
        }
    }

    function update(isoDate) {
        if (isoDate) {
            const [yy, mm, dd] = isoDate.split('-').map(Number);
            selected = new Date(yy, mm - 1, dd);
            view = new Date(yy, mm - 1, 1);
        }
        mode = 'days';
        render();
    }

    render();
    return { update };
}
