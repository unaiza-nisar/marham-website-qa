// "Join as Doctor" (/register/doctor, old site), on phone and desktop. The form is NEVER sent:
//  - every test leaves required fields empty, so the page's own checks stop it;
//  - every POST to Marham is stopped in the browser as well (guard.js), and each test checks none was tried.
// No name, real phone number or real email is typed. Mapped on the live site on 28 Dec 2026.
const { test, expect } = require('./fixtures');
const { start, openPage } = require('./readonly');

const PATH = '/register/doctor';
const REQUIRED = ['name', 'speciality_id', 'city', 'phone', 'email', 'qualification', 'experience', 'documents'];

let session;
let form;
test.beforeEach(async ({ page }) => {
  session = await start(page);
  form = page.locator('#doctor_request_form');
});
test.afterEach(() => { expect(session.stopped, 'the form was not sent').toEqual([]); });

const submit = () => form.getByRole('button', { name: /create your profile/i });
const error = (field) => form.locator(`#${field}-error`);

test('join as doctor: the form asks for everything Marham needs', async ({ page }, info) => {
  await openPage(page, PATH);
  for (const field of REQUIRED) await expect.soft(form.locator(`#${field}`), `${field} is required`).toHaveAttribute('required', /.*/);
  const options = (id) => form.locator(`#${id} option`).evaluateAll((os) => os.filter((o) => o.value).map((o) => o.textContent.trim()));
  const specialties = await options('speciality_id');
  const cities = await options('city');
  info.annotations.push({ type: 'choices', description: `${specialties.length} specialties, ${cities.length} cities` });
  expect.soft(specialties, 'common specialties can be chosen').toEqual(expect.arrayContaining(['Dermatologist', 'Gynecologist', 'Pediatrician', 'Dentist']));
  expect.soft(cities, 'the big cities can be chosen').toEqual(expect.arrayContaining(['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi']));
  await expect(submit()).toBeVisible();
});

test('join as doctor: an empty form is not sent and every missing field is named', async ({ page }) => {
  await openPage(page, PATH);
  await submit().click();
  for (const field of REQUIRED) await expect.soft(error(field), `${field} shows a message`).toHaveText(/required|please (select|upload)/i);
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
});

test('join as doctor: a wrong phone number, email and experience are refused', async ({ page }) => {
  await openPage(page, PATH);
  await form.locator('#phone').fill('123');
  await form.locator('#email').fill('not-an-email');
  await form.locator('#experience').fill('-5');
  await submit().click(); // the other required fields are empty, so this can never be sent
  await expect.soft(error('phone')).toHaveText(/valid number/i);
  await expect.soft(error('email')).toHaveText(/valid email/i);
  await expect.soft(error('experience')).toHaveText(/greater than or equal to 0/i);
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
});

test('join as doctor: documents: a PDF is added and can be removed, another file type is refused', async ({ page }) => {
  await openPage(page, PATH);
  const files = form.locator('#documents');
  const added = page.locator('#documents-list li');
  await files.setInputFiles({ name: 'qa-test.txt', mimeType: 'text/plain', buffer: Buffer.from('QA TEST') });
  await expect(page.locator('#registration-message'), 'the page says which files are allowed').toHaveText(/images or PDF/i);
  await expect(added).toHaveCount(0);
  await files.setInputFiles({ name: 'qa-test.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 QA TEST') });
  await expect(added).toHaveCount(1);
  await page.getByRole('button', { name: 'Remove qa-test.pdf' }).click();
  await expect(added).toHaveCount(0);
});
