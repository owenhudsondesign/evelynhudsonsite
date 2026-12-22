(function () {
  var form = document.getElementById('email-form');
  var button = form.querySelector('input[type="submit"]');
  var done = document.querySelector('.w-form-done');
  var fail = document.querySelector('.w-form-fail');

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    // Keep webflow.js from also sending the form to Webflow.
    event.stopPropagation();

    var label = button.value;
    button.disabled = true;
    button.value = button.dataset.wait;
    fail.style.display = 'none';

    try {
      var response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      if (!response.ok) throw new Error('Contact form returned ' + response.status);
      form.style.display = 'none';
      done.style.display = 'block';
    } catch (error) {
      console.error(error);
      fail.style.display = 'block';
    } finally {
      button.disabled = false;
      button.value = label;
    }
  });
})();
