/* ====================================================================
   EVERYTHING ABOUT THE BUSINESS LIVES HERE.
   To use this site for another company, change this file only.
   ==================================================================== */
window.BUSINESS = {
  name: 'Kampe',
  fullName: 'Kampe Car Hire',
  city: 'Lagos',

  // The number that gets the bookings: country code first, no plus sign, no spaces
  whatsapp: '2348005550100',
  phone: '0800 555 0100',
  email: 'hello@kampe.example',
  address: '12 Sample Close, Ikeja, Lagos',
  hours: 'Every day, 6am to 10pm',

  // The colour of the showroom, the buttons and the headings
  colour: '#6d0f1b',

  // Set to false when the details above are real. It removes the "sample" notes.
  sample: true,

  // Prices are in naira
  driverPerDay: 15000,
  outsideCityExtra: 0.3, // 0.3 means 30% more for trips outside the city
};

/* The cars. `model` is one of: saloon, executive, suv, large, minibus. */
window.CARS = [
  {
    id: 'saloon', model: 'saloon',
    name: 'Everyday saloon', short: 'For work, errands and airport runs.',
    price: 65000, seats: 4, bags: 3, gear: 'Automatic', fuel: 'Petrol', selfDrive: true,
    colours: [['Silver', '#8d9198'], ['White', '#eceae6'], ['Midnight', '#12203f'], ['Wine', '#5b0a16']],
  },
  {
    id: 'executive', model: 'executive',
    name: 'Executive saloon', short: 'For meetings, VIP guests and weddings.',
    price: 160000, seats: 4, bags: 3, gear: 'Automatic', fuel: 'Petrol', selfDrive: false,
    colours: [['Black', '#08080a'], ['Graphite', '#3b3e44'], ['Pearl', '#e9e6df'], ['Emerald', '#0b2f27']],
  },
  {
    id: 'suv', model: 'suv',
    name: 'Family SUV', short: 'High seats and a big boot for bad roads.',
    price: 110000, seats: 5, bags: 4, gear: 'Automatic', fuel: 'Petrol', selfDrive: true,
    colours: [['Ocean', '#1f4a80'], ['White', '#eceae6'], ['Clay', '#a4472a'], ['Black', '#0b0b0d']],
  },
  {
    id: 'large', model: 'large',
    name: 'Seven-seat SUV', short: 'Three rows, for family trips and convoys.',
    price: 220000, seats: 7, bags: 5, gear: 'Automatic', fuel: 'Petrol', selfDrive: false,
    colours: [['Graphite', '#45484e'], ['Black', '#08080a'], ['Pearl', '#e9e6df'], ['Bronze', '#6b4f36']],
  },
  {
    id: 'minibus', model: 'minibus',
    name: 'Minibus', short: 'Church groups, staff buses and school trips.',
    price: 140000, seats: 14, bags: 8, gear: 'Manual', fuel: 'Diesel', selfDrive: false,
    colours: [['White', '#f0efec'], ['Silver', '#8d9198'], ['Sky', '#5f93b8'], ['Black', '#0d0d10']],
  },
];
