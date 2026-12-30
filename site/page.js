/* Everything on the page except the 3D: words, prices, the booking form. */
{
  const B = window.BUSINESS, CARS = window.CARS;
  const $ = (id) => document.getElementById(id);
  const naira = (n) => '₦' + Math.round(n).toLocaleString('en-NG');
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  /* ---------- Business details from config.js ---------- */
  document.documentElement.style.setProperty('--main', B.colour);
  document.title = B.fullName;
  const fill = { ...B, driver: naira(B.driverPerDay) };
  document.querySelectorAll('[data-fill]').forEach((e) => (e.textContent = fill[e.dataset.fill]));
  if (!B.sample) document.querySelectorAll('.sample').forEach((e) => e.remove());

  /* ---------- The booking being put together ---------- */
  const order = { car: CARS[0], days: 1, driver: true, out: false };

  const price = (o) => {
    let day = o.car.price * (o.out ? 1 + B.outsideCityExtra : 1);
    if (o.driver) day += B.driverPerDay;
    return day * o.days;
  };

  /* ---------- Car list ---------- */
  const make = (tag, text, name) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: name ?? '' });
  for (const car of CARS) {
    const card = make('article'), row = make('div', '', 'row'), cost = make('p');
    const img = Object.assign(new Image(900, 507), { src: `photos/${car.model}.webp`, alt: car.name, loading: 'lazy' });
    const go = Object.assign(make('button', 'See it in 3D', 'button'), { type: 'button' });
    go.setAttribute('aria-label', `See the ${car.name.toLowerCase()} in 3D`);
    go.onclick = () => window.showroom?.open(CARS.indexOf(car));
    cost.append(make('strong', naira(car.price)), make('span', `a day, ${car.seats} seats`));
    row.append(cost, go);
    card.append(img, make('h3', car.name), make('p', car.short), row);
    $('cars').append(card);
    $('f-car').append(new Option(`${car.name}, ${naira(car.price)} a day`, car.id));
  }

  /* ---------- Services ---------- */
  [
    ['Airport pickup', 'We track the flight and wait at arrivals with your name on a board.'],
    ['Weddings and parties', 'A washed and dressed car for the couple, and minibuses for the family.'],
    ['Company hire', 'Monthly cars with drivers for your staff, on one invoice.'],
    [`Trips outside ${B.city}`, 'Drivers who know the road, and a car that is checked before it leaves.'],
  ].forEach(([title, text]) => {
    const li = make('li');
    li.append(make('h3', title), make('p', text));
    $('jobs').append(li);
  });

  /* ---------- The panel beside one car ---------- */
  function drawPanel() {
    const { car } = order;
    $('p-name').textContent = car.name;
    $('p-short').textContent = car.short;
    $('p-specs').replaceChildren(...[[car.seats, 'seats'], [car.bags, 'bags'], [car.gear, 'gearbox'], [car.fuel, 'fuel']].map(([a, b]) => {
      const li = make('li');
      li.append(make('b', a), make('span', b));
      return li;
    }));
    $('p-colours').replaceChildren(...car.colours.map(([name, hex], i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', title: name });
      b.style.setProperty('--c', hex);
      b.setAttribute('aria-label', name);
      b.setAttribute('aria-pressed', i === (car.colour ?? 0));
      b.onclick = () => {
        car.colour = i;
        window.showroom?.paint(CARS.indexOf(car), hex);
        [...$('p-colours').children].forEach((c, k) => c.setAttribute('aria-pressed', k === i));
      };
      return b;
    }));
    $('driver-no').disabled = !car.selfDrive;
    if (!car.selfDrive) order.driver = true;
    $('p-note').textContent = car.selfDrive ? '' : 'This one always comes with a driver.';
    drawTotal();
  }
  function drawTotal() {
    $(order.driver ? 'driver-yes' : 'driver-no').checked = true;
    $(order.out ? 'trip-out' : 'trip-in').checked = true;
    $('p-days').textContent = order.days;
    $('less').disabled = order.days < 2;
    $('p-total').textContent = naira(price(order));
    $('p-sum').textContent = `for ${plural(order.days, 'day')}${order.driver ? ' with a driver' : ''}`;
  }
  $('driver-yes').onchange = $('driver-no').onchange = () => { order.driver = $('driver-yes').checked; drawTotal(); };
  $('trip-in').onchange = $('trip-out').onchange = () => { order.out = $('trip-out').checked; drawTotal(); };
  $('less').onclick = () => { order.days = Math.max(1, order.days - 1); drawTotal(); };
  $('more').onclick = () => { order.days = Math.min(60, order.days + 1); drawTotal(); };

  /* showroom.js calls this when a car opens */
  window.showCar = (i) => { order.car = CARS[i]; drawPanel(); $('panel').scrollTop = 0; };

  $('choose').onclick = () => {
    $('f-car').value = order.car.id;
    $('f-days').value = order.days;
    $('f-driver').value = order.driver ? 'yes' : 'no';
    $('f-trip').value = order.out ? 'out' : 'in';
    drawForm();
    window.showroom?.close();
    $('book').scrollIntoView({ behavior: 'instant' });
    $('f-name').focus({ preventScroll: true });
  };

  /* ---------- The form ---------- */
  const today = new Date();
  $('f-date').min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const read = () => {
    const car = CARS.find((c) => c.id === $('f-car').value);
    return { car, days: Math.min(60, Math.max(1, parseInt($('f-days').value, 10) || 1)), driver: $('f-driver').value === 'yes' || !car.selfDrive, out: $('f-trip').value === 'out' };
  };
  function drawForm() {
    const o = read();
    $('f-driver').options[1].disabled = !o.car.selfDrive;
    if (!o.car.selfDrive) $('f-driver').value = 'yes';
    $('f-total').replaceChildren(make('strong', naira(price(o))), ` for ${plural(o.days, 'day')}${o.driver ? ', driver included' : ''}`);
    $('ready').hidden = true;
  }
  $('form').addEventListener('input', () => { $('f-error').textContent = ''; drawForm(); });
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const need = [['f-name', 'your name'], ['f-date', 'the first day'], ['f-place', 'where to bring the car']];
    const missing = need.filter(([id]) => {
      const bad = !$(id).value.trim() || !$(id).checkValidity();
      $(id).setAttribute('aria-invalid', bad);
      return bad;
    });
    if (missing.length) {
      $('f-error').textContent = `Please add ${missing.map((m) => m[1]).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`;
      $(missing[0][0]).focus();
      return;
    }
    const o = read();
    const [y, m, d] = $('f-date').value.split('-').map(Number);
    const text = [
      `Hello ${B.fullName}, I'd like to book a car.`, '',
      `Name: ${$('f-name').value.trim()}`,
      `Car: ${o.car.name}`,
      `From: ${new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`,
      `Days: ${o.days}`,
      `Driver: ${o.driver ? 'Yes' : 'No, I will drive'}`,
      `Trip: ${o.out ? 'Outside' : 'In'} ${B.city}`,
      `Bring it to: ${$('f-place').value.trim()}`,
      `Total: ${naira(price(o))}`,
    ].join('\n');
    $('message').textContent = text;
    $('send').href = `https://wa.me/${B.whatsapp}?text=${encodeURIComponent(text)}`;
    $('ready').hidden = false;
    $('ready').scrollIntoView({ block: 'nearest' });
  });
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('message').textContent);
      $('copy').textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren($('message'));
      $('copy').textContent = 'Selected, now copy it';
    }
    setTimeout(() => ($('copy').textContent = 'Copy message'), 2500);
  };

  /* ---------- Phones that can't show the 3D ----------
     They get a photo in the showroom, and the car buttons go to the booking form. */
  window.noShowroom = () => {
    if (document.body.classList.contains('flat')) return;
    document.body.classList.add('flat');
    const photo = Object.assign(new Image(), { src: `photos/${CARS[2].model}.webp`, alt: CARS[2].name });
    $('stage').replaceChildren(photo);
    [...$('cars').querySelectorAll('button')].forEach((b, i) => {
      b.textContent = 'Book';
      b.setAttribute('aria-label', `Book the ${CARS[i].name.toLowerCase()}`);
      b.onclick = () => {
        $('f-car').value = CARS[i].id;
        drawForm();
        $('book').scrollIntoView();
      };
    });
  };
  if (!HTMLScriptElement.supports?.('importmap')) window.noShowroom(); // older than iOS 16.4

  drawPanel();
  drawForm();
}
