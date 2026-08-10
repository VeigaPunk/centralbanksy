/* CentralBanksy — light interaction: aesthetic reprice board only */

(function () {
  var btn = document.getElementById("btn-reprice");
  var policy = document.getElementById("rate-policy");
  var felt = document.getElementById("rate-felt");
  var guide = document.getElementById("rate-guide");
  var trust = document.getElementById("rate-trust");
  var board = document.getElementById("rate-board");
  if (!btn || !board) return;

  var policies = ["5.50%", "5.25%", "5.00%", "4.75%", "4.50%", "hold", "TBD"];
  var felts = ["“High”", "“Sticky”", "“Transitory”", "“Elevated”", "“Fine”"];
  var guides = ["data dependent", "higher for longer", "patient", "vigilant", "flexible"];
  var i = 0;

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  btn.addEventListener("click", function () {
    i += 1;
    policy.textContent = pick(policies);
    felt.textContent = pick(felts);
    guide.textContent = pick(guides);
    trust.textContent = String(28 + Math.floor(Math.random() * 45));

    var cards = board.querySelectorAll(".board-card");
    cards.forEach(function (card, idx) {
      card.classList.remove("is-flash");
      // reflow for replay
      void card.offsetWidth;
      setTimeout(function () {
        card.classList.add("is-flash");
      }, idx * 40);
    });

    setTimeout(function () {
      cards.forEach(function (card) {
        card.classList.remove("is-flash");
      });
    }, 700);
  });
})();
