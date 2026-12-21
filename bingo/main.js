/* SHINY_FLAKES Bingo — watch-party squares only (series/doc vibes, not real-world advice) */

(function () {
  var STORAGE_KEY = "shiny-flakes-bingo-v1";

  // Fan watch-party prompts: show tropes, characters energy, internet-teen aesthetic.
  // No operational detail. Pure meme fuel.
  var POOL = [
    "Someone is way too confident for their age",
    "Parents have no idea",
    "Childhood bedroom command center",
    "Blue light, 3am energy",
    "“It’s just business” monologue",
    "Awkward crush subplot",
    "Best friend becomes co-conspirator",
    "School vs secret empire double life",
    "German small-city boredom mentioned",
    "Package arrives at the worst time",
    "Someone almost gets caught",
    "Laptop glow on a face",
    "Fake name / online persona drop",
    "Moral panic news clip energy",
    "“We’re not bad people” denial",
    "Crypto-bro-before-crypto vibes",
    "Montage of packing boxes (show-style)",
    "Rival shows up",
    "Party that goes sideways",
    "Someone films evidence they shouldn’t",
    "Police pressure ramps up",
    "Friendship tested by greed",
    "Love interest finds out",
    "“I can stop anytime” energy",
    "Forum / chat-room aesthetic",
    "Hoodie + headset main character",
    "Someone brags online",
    "Money appears too fast",
    "Parents walk in mid-scheme",
    "Bike / scooter getaway energy",
    "Teacher almost notices",
    "Code on screen that looks real-ish",
    "“Think bigger” speech",
    "Betrayal incoming…",
    "Flashback to how it started",
    "Someone panics and deletes history",
    "Warehouse / storage flex (TV)",
    "Montage set to a banger",
    "Character says something iconic",
    "Credits leave you unwell",
    "Doc talking-head cut-in energy",
    "“Inspired by a true story” chill",
    "Shirtless villain monologue (optional)",
    "Group chat chaos",
    "Someone uses the wrong name in public",
    "Empire logo / brand drop",
    "“God mode” arrogance unlocked",
    "The whole thing is about loneliness, actually",
  ];

  // Where words too long for a phone-width square may split. Prompts are stored and announced unsplit.
  var SPLITS = {};
  (
    "ac-tually aes-thetic any-time ar-ro-gance Be-trayal busi-ness Char-acter char-acter Child-hood " +
    "con-fi-dent con-spira-tor evi-dence Flash-back Friend-ship in-coming In-spired inter-est lone-liness " +
    "men-tioned mono-logue op-tional pres-sure Shirt-less should-n’t side-ways some-thing talk-ing " +
    "un-locked Ware-house"
  ).split(" ").forEach(function (word) {
    SPLITS[word.replace(/-/g, "")] = word.replace(/-/g, "\u00AD");
  });

  function softHyphenate(text) {
    return text.replace(/[A-Za-z’]+/g, function (word) {
      return SPLITS[word] || word;
    });
  }

  var gridEl = document.getElementById("grid");
  var statEl = document.getElementById("stat");
  var winEl = document.getElementById("win");
  var btnShuffle = document.getElementById("btn-shuffle");
  var btnClear = document.getElementById("btn-clear");
  var btnKeep = document.getElementById("btn-keep");
  var btnAgain = document.getElementById("btn-again");

  var state = {
    phrases: [],
    marked: Array(25).fill(false),
    won: false,
    winLine: null,
  };

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function pickPhrases() {
    var picks = shuffle(POOL).slice(0, 24);
    var cells = [];
    var p = 0;
    for (var i = 0; i < 25; i++) {
      if (i === 12) cells.push(null);
      else cells.push(picks[p++]);
    }
    return cells;
  }

  function save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          phrases: state.phrases,
          marked: state.marked,
          won: state.won,
          winLine: state.winLine,
        })
      );
    } catch (e) {}
  }

  function isCard(phrases) {
    return (
      Array.isArray(phrases) &&
      phrases.length === 25 &&
      phrases.every(function (p, i) {
        return i === 12 || (typeof p === "string" && p.trim() !== "");
      })
    );
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || !isCard(data.phrases)) return false;
      state.phrases = data.phrases;
      state.marked = Array.isArray(data.marked) ? data.marked.slice(0, 25) : Array(25).fill(false);
      while (state.marked.length < 25) state.marked.push(false);
      state.marked[12] = true;
      state.won = !!data.won;
      state.winLine = data.winLine || null;
      return true;
    } catch (e) {
      return false;
    }
  }

  function lines() {
    var out = [];
    var r, c, row, col, d1, d2;
    for (r = 0; r < 5; r++) {
      row = [];
      for (c = 0; c < 5; c++) row.push(r * 5 + c);
      out.push(row);
    }
    for (c = 0; c < 5; c++) {
      col = [];
      for (r = 0; r < 5; r++) col.push(r * 5 + c);
      out.push(col);
    }
    d1 = [];
    d2 = [];
    for (r = 0; r < 5; r++) {
      d1.push(r * 5 + r);
      d2.push(r * 5 + (4 - r));
    }
    out.push(d1, d2);
    return out;
  }

  function findWin() {
    var all = lines();
    for (var i = 0; i < all.length; i++) {
      var line = all[i];
      var ok = true;
      for (var j = 0; j < line.length; j++) {
        if (!state.marked[line[j]]) {
          ok = false;
          break;
        }
      }
      if (ok) return line;
    }
    return null;
  }

  function markedCount() {
    var n = 0;
    for (var i = 0; i < 25; i++) {
      if (i === 12) continue;
      if (state.marked[i]) n++;
    }
    return n;
  }

  function updateStat() {
    statEl.textContent = markedCount() + " / 24 marked";
  }

  function render() {
    // The board is rebuilt on every change, so keep keyboard focus on its square.
    var focused = Array.prototype.indexOf.call(gridEl.children, document.activeElement);
    gridEl.innerHTML = "";
    var winSet = {};
    if (state.winLine) {
      for (var w = 0; w < state.winLine.length; w++) winSet[state.winLine[w]] = true;
    }

    for (var i = 0; i < 25; i++) {
      (function (idx) {
        var isFree = idx === 12;
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cell";
        btn.setAttribute("aria-pressed", state.marked[idx] ? "true" : "false");
        if (isFree) {
          btn.classList.add("is-free", "is-marked");
          btn.disabled = true;
          btn.setAttribute("aria-label", "Free space — childhood bedroom");
        } else {
          btn.setAttribute("aria-label", state.phrases[idx]);
        }
        if (state.marked[idx]) btn.classList.add("is-marked");
        if (winSet[idx]) btn.classList.add("is-win-line");

        var label = document.createElement("span");
        label.className = "cell-label";
        label.textContent = isFree ? "BEDROOM" : softHyphenate(state.phrases[idx]);
        btn.appendChild(label);

        if (!isFree) {
          btn.addEventListener("click", function () {
            toggle(idx);
          });
        }
        gridEl.appendChild(btn);
      })(i);
    }
    if (focused > -1) gridEl.children[focused].focus();
    updateStat();
  }

  function toggle(idx) {
    if (idx === 12) return;
    state.marked[idx] = !state.marked[idx];
    state.winLine = findWin();
    var nowWin = !!state.winLine;
    var firstWin = nowWin && !state.won;
    state.won = nowWin;
    save();
    render();
    if (firstWin) showWin();
    else if (!nowWin) hideWin();
  }

  var returnFocus = -1;

  function showWin() {
    returnFocus = Array.prototype.indexOf.call(gridEl.children, document.activeElement);
    winEl.hidden = false;
    btnKeep.focus();
  }

  function hideWin() {
    if (winEl.hidden) return;
    winEl.hidden = true;
    if (returnFocus > -1) gridEl.children[returnFocus].focus();
  }

  function newCard() {
    state.phrases = pickPhrases();
    state.marked = Array(25).fill(false);
    state.marked[12] = true;
    state.won = false;
    state.winLine = null;
    save();
    hideWin();
    render();
  }

  function clearMarks() {
    state.marked = Array(25).fill(false);
    state.marked[12] = true;
    state.won = false;
    state.winLine = null;
    save();
    hideWin();
    render();
  }

  btnShuffle.addEventListener("click", newCard);
  btnClear.addEventListener("click", clearMarks);
  btnKeep.addEventListener("click", hideWin);
  btnAgain.addEventListener("click", newCard);

  winEl.addEventListener("click", function (e) {
    if (e.target === winEl) hideWin();
  });
  document.addEventListener("keydown", function (e) {
    if (winEl.hidden) return;
    if (e.key === "Escape") hideWin();
    else if (e.key === "Tab") {
      // Keep Tab inside the dialog: it has exactly two controls.
      e.preventDefault();
      (document.activeElement === btnKeep ? btnAgain : btnKeep).focus();
    }
  });

  if (!load()) newCard();
  else {
    state.marked[12] = true;
    state.winLine = findWin();
    state.won = !!state.winLine;
    render();
  }
})();
