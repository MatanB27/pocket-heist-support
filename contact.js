'use strict';
const form = document.querySelector('#support');
const send = form.querySelector('button');
const statusLine = document.querySelector('#status');
const database = 'projects/pocket-heist-mb27/databases/(default)';
const endpoint = 'https://firestore.googleapis.com/v1/' + database + '/documents:commit';

form.addEventListener('input', event => {
  event.target.setCustomValidity('');
  statusLine.textContent = '';
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (send.disabled) return;
  const {title, message, email} = form.elements;
  for (const field of [title, message]) {
    if (!field.value.trim()) {
      field.setCustomValidity('Please enter some text.');
      field.reportValidity();
      return;
    }
  }
  if (email.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) {
    email.setCustomValidity('Enter a complete email address or leave this field blank.');
    email.reportValidity();
    return;
  }
  const slot = Math.floor(Date.now() / 15000) * 15;
  const fields = {};
  for (const field of [title, message, email]) {
    fields[field.name] = {stringValue: field.value.trim()};
  }
  const write = {
    update: {name: database + '/documents/supportRequests/' + slot, fields},
    currentDocument: {exists: false},
    updateTransforms: [{fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME'}]
  };
  send.disabled = true;
  for (const field of [title, message, email]) field.readOnly = true;
  statusLine.textContent = 'Sending…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let failure = 'Network';
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      signal: controller.signal, body: JSON.stringify({writes: [write]})
    });
    failure = 'HTTP ' + response.status;
    if (!response.ok) throw new Error('Unconfirmed');
    const receipt = await response.json();
    if (!receipt.writeResults?.[0]?.updateTime) throw new Error('Missing receipt');
    form.reset();
    statusLine.textContent = 'Message received. Your reference is PH-' + slot + '.';
    statusLine.dataset.state = 'ok';
  } catch {
    statusLine.dataset.state = 'error';
    statusLine.textContent = 'We couldn’t confirm delivery (' + failure + '). Try again in 15 seconds or email us below. Your text is still here.';
  } finally {
    clearTimeout(timeout);
    send.disabled = false;
    for (const field of [title, message, email]) field.readOnly = false;
  }
});
send.disabled = false;
