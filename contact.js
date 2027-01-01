'use strict';
const form = document.querySelector('#support');
const deletion = form.dataset.request === 'deletion';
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
  if (send.disabled || !form.reportValidity()) return;
  const {title, message, email} = form.elements;
  for (const field of (deletion ? [] : [title, message])) {
    if (!field.value.trim()) {
      field.setCustomValidity('Please enter some text.');
      field.reportValidity();
      return;
    }
  }
  if (email.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) {
    email.setCustomValidity(deletion ? 'Enter a complete email address.' : 'Enter a complete email address or leave this field blank.');
    email.reportValidity();
    return;
  }
  const slot = Math.floor(Date.now() / 15000) * 15;
  // This is an unverified request. It never modifies an account or a save.
  const fields = {email: {stringValue: email.value.trim()}};
  if (deletion) {
    const {provider, player, confirmRequest} = form.elements;
    if (!confirmRequest.checked || !email.value.trim() || !provider.value) return;
    const playerId = player.value.trim();
    fields.title = {stringValue: 'Account deletion request (unverified)'};
    fields.message = {stringValue: [
      'Verify ownership independently before making any changes.',
      'Sign-in method ' + provider.value,
      'Player ID ' + (playerId || 'not supplied'),
      'Player requested deletion of their Pocket Heist account and associated game data.'
    ].join('\n')};
  } else {
    fields.title = {stringValue: title.value.trim()};
    fields.message = {stringValue: message.value.trim()};
  }
  const write = {
    update: {name: database + '/documents/supportRequests/' + slot, fields},
    currentDocument: {exists: false},
    updateTransforms: [{fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME'}]
  };
  send.disabled = true;
  const inputs = [...form.querySelectorAll('input, select, textarea')];
  for (const field of inputs) field.disabled = true;
  delete statusLine.dataset.state;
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
    if (deletion) {
      send.hidden = true;
      statusLine.textContent = 'Request received. Save reference PH-' + slot + '. We’ll email you to verify ownership. Your account is still active.';
      statusLine.focus();
    } else {
      statusLine.textContent = 'Message received. Your reference is PH-' + slot + '.';
    }
    statusLine.dataset.state = 'ok';
  } catch {
    statusLine.dataset.state = 'error';
    statusLine.textContent = 'We couldn’t confirm delivery (' + failure + '). Try again in 15 seconds or email us below. Your text is still here.';
  } finally {
    clearTimeout(timeout);
    if (!send.hidden) {
      send.disabled = false;
      for (const field of inputs) field.disabled = false;
    }
  }
});
send.disabled = false;
