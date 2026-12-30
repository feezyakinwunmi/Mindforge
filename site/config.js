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

/* The cars. `model` picks the photos: saloon, executive, suv, large or minibus. */
window.CARS = [
  {
    id: 'saloon', model: 'saloon',
    name: 'Everyday saloon', short: 'For work, errands and airport runs.',
    price: 65000, seats: 4, bags: 3, gear: 'Automatic', fuel: 'Petrol', selfDrive: true,
  },
  {
    id: 'executive', model: 'executive',
    name: 'Executive saloon', short: 'For meetings, VIP guests and weddings.',
    price: 160000, seats: 4, bags: 3, gear: 'Automatic', fuel: 'Petrol', selfDrive: false,
  },
  {
    id: 'suv', model: 'suv',
    name: 'Family SUV', short: 'High seats and a big boot for bad roads.',
    price: 110000, seats: 5, bags: 4, gear: 'Automatic', fuel: 'Petrol', selfDrive: true,
  },
  {
    id: 'large', model: 'large',
    name: 'Seven-seat SUV', short: 'Three rows, for family trips and convoys.',
    price: 220000, seats: 7, bags: 5, gear: 'Automatic', fuel: 'Petrol', selfDrive: false,
  },
  {
    id: 'minibus', model: 'minibus',
    name: 'Minibus', short: 'Church groups, staff buses and school trips.',
    price: 140000, seats: 14, bags: 8, gear: 'Manual', fuel: 'Diesel', selfDrive: false,
  },
];
