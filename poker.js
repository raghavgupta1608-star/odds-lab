/* Odds Lab poker: heads-up hold'em vs the computer, play money.
   Your chance to win is counted from the cards you haven't seen. */
(function () {
    'use strict';

    var SUITS = [
        { suit: '♠', red: false },
        { suit: '♥', red: true },
        { suit: '♦', red: true },
        { suit: '♣', red: false },
    ];
    var RANK_LABELS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
    var RANK_WORDS = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };
    var RANK_PLURALS = { 2: 'twos', 3: 'threes', 4: 'fours', 5: 'fives', 6: 'sixes', 7: 'sevens', 8: 'eights', 9: 'nines', 10: 'tens', 11: 'jacks', 12: 'queens', 13: 'kings', 14: 'aces' };
    var START_BALANCE = 1000;
    var STAY = 25;
    var STREET_NAMES = ['preflop', 'the flop', 'the turn', 'the river'];

    function freshDeck() {
        var deck = [];
        for (var rank = 2; rank <= 14; rank++) {
            for (var s = 0; s < SUITS.length; s++) {
                deck.push({ rank: rank, label: RANK_LABELS[rank] || String(rank), suit: SUITS[s].suit, red: SUITS[s].red, si: s });
            }
        }
        for (var i = deck.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = deck[i]; deck[i] = deck[j]; deck[j] = t;
        }
        return deck;
    }

    // Highest straight top card available from a rank set, or 0. The wheel
    // (A-2-3-4-5) counts as a straight to the 5.
    function straightHigh(avail) {
        for (var high = 14; high >= 6; high--) {
            if (avail[high] && avail[high - 1] && avail[high - 2] && avail[high - 3] && avail[high - 4]) return high;
        }
        if (avail[14] && avail[5] && avail[4] && avail[3] && avail[2]) return 5;
        return 0;
    }

    // Best 5-card hand out of 2 to 7 cards. Returns a score array; bigger is
    // better compared lexicographically. Category: 8 straight flush, 7 quads,
    // 6 full house, 5 flush, 4 straight, 3 trips, 2 two pair, 1 pair, 0 high.
    function evaluate(cards) {
        var counts = new Array(15).fill(0);
        var suitRanks = [[], [], [], []];
        for (var i = 0; i < cards.length; i++) {
            counts[cards[i].rank]++;
            suitRanks[cards[i].si].push(cards[i].rank);
        }
        var flushSuit = -1;
        for (var s = 0; s < 4; s++) {
            if (suitRanks[s].length >= 5) flushSuit = s;
        }
        var avail = new Array(15).fill(false);
        for (var r = 2; r <= 14; r++) avail[r] = counts[r] > 0;

        if (flushSuit >= 0) {
            var availF = new Array(15).fill(false);
            for (var k = 0; k < suitRanks[flushSuit].length; k++) availF[suitRanks[flushSuit][k]] = true;
            var sf = straightHigh(availF);
            if (sf) return [8, sf];
        }
        var quad = 0, trips = [], pairs = [];
        for (var r2 = 14; r2 >= 2; r2--) {
            if (counts[r2] === 4) quad = r2;
            else if (counts[r2] === 3) trips.push(r2);
            else if (counts[r2] === 2) pairs.push(r2);
        }
        function kickers(exclude, n) {
            var out = [];
            for (var r3 = 14; r3 >= 2 && out.length < n; r3--) {
                if (counts[r3] > 0 && exclude.indexOf(r3) === -1) out.push(r3);
            }
            return out;
        }
        if (quad) return [7, quad].concat(kickers([quad], 1));
        if (trips.length && (pairs.length || trips.length > 1)) {
            return [6, trips[0], pairs.length ? pairs[0] : trips[1]];
        }
        if (flushSuit >= 0) {
            var ranks = suitRanks[flushSuit].slice().sort(function (a, b) { return b - a; }).slice(0, 5);
            return [5].concat(ranks);
        }
        var sh = straightHigh(avail);
        if (sh) return [4, sh];
        if (trips.length) return [3, trips[0]].concat(kickers([trips[0]], 2));
        if (pairs.length >= 2) return [2, pairs[0], pairs[1]].concat(kickers([pairs[0], pairs[1]], 1));
        if (pairs.length === 1) return [1, pairs[0]].concat(kickers([pairs[0]], 3));
        return [0].concat(kickers([], 5));
    }

    function cmp(a, b) {
        var n = Math.max(a.length, b.length);
        for (var i = 0; i < n; i++) {
            var x = a[i] || 0, y = b[i] || 0;
            if (x !== y) return x - y;
        }
        return 0;
    }

    function handName(score) {
        switch (score[0]) {
            case 8: return score[1] === 14 ? 'a royal flush' : 'a straight flush to the ' + RANK_WORDS[score[1]];
            case 7: return 'four of a kind, ' + RANK_PLURALS[score[1]];
            case 6: return 'a full house, ' + RANK_PLURALS[score[1]] + ' full of ' + RANK_PLURALS[score[2]];
            case 5: return 'a flush, ' + RANK_WORDS[score[1]] + ' high';
            case 4: return 'a straight to the ' + RANK_WORDS[score[1]];
            case 3: return 'three of a kind, ' + RANK_PLURALS[score[1]];
            case 2: return 'two pair, ' + RANK_PLURALS[score[1]] + ' and ' + RANK_PLURALS[score[2]];
            case 1: return 'a pair of ' + RANK_PLURALS[score[1]];
            default: return 'high card ' + RANK_WORDS[score[1]];
        }
    }

    // Chance to win at showdown from the player's seat: the computer's two
    // cards and any board cards still to come are all unseen.
    function winChance(hole, board, unseen) {
        var need = 5 - board.length;
        var win = 0, tie = 0;
        if (need === 0) {
            var mine = evaluate(hole.concat(board));
            var total = 0;
            for (var i = 0; i < unseen.length; i++) {
                for (var j = i + 1; j < unseen.length; j++) {
                    var d = cmp(mine, evaluate([unseen[i], unseen[j]].concat(board)));
                    if (d > 0) win++;
                    else if (d === 0) tie++;
                    total++;
                }
            }
            return { p: (win + tie / 2) / total, win: win, tie: tie, total: total, exact: true };
        }
        var trials = 4000, k = 2 + need;
        var u = unseen.slice();
        for (var t = 0; t < trials; t++) {
            for (var m = 0; m < k; m++) {
                var j2 = m + Math.floor(Math.random() * (u.length - m));
                var tmp = u[m]; u[m] = u[j2]; u[j2] = tmp;
            }
            var bd = board.concat(u.slice(2, k));
            var d2 = cmp(evaluate(hole.concat(bd)), evaluate([u[0], u[1]].concat(bd)));
            if (d2 > 0) win++;
            else if (d2 === 0) tie++;
        }
        return { p: (win + tie / 2) / trials, win: win, tie: tie, total: trials, exact: false };
    }

    // Flush and straight draws still available, with the number of unseen
    // cards that complete one.
    function drawInfo(hole, board, unseen) {
        var cards = hole.concat(board);
        var cur = evaluate(cards);
        var suitCounts = [0, 0, 0, 0];
        for (var i = 0; i < cards.length; i++) suitCounts[cards[i].si]++;
        var flushSuit = -1;
        for (var s = 0; s < 4; s++) if (suitCounts[s] === 4) flushSuit = s;
        var flushDraw = cur[0] < 5 && flushSuit >= 0;

        var avail = new Array(15).fill(false);
        for (var i2 = 0; i2 < cards.length; i2++) avail[cards[i2].rank] = true;
        var completing = new Array(15).fill(false);
        var nRanks = 0;
        if (cur[0] < 4) {
            for (var r = 2; r <= 14; r++) {
                if (avail[r]) continue;
                avail[r] = true;
                if (straightHigh(avail)) { completing[r] = true; nRanks++; }
                avail[r] = false;
            }
        }
        var straightDraw = nRanks > 0;
        if (!flushDraw && !straightDraw) return { parts: [], outs: 0 };

        var outs = 0;
        for (var i3 = 0; i3 < unseen.length; i3++) {
            var c = unseen[i3];
            if ((flushDraw && c.si === flushSuit) || (straightDraw && completing[c.rank])) outs++;
        }
        var parts = [];
        if (flushDraw) parts.push('a flush draw');
        if (straightDraw) parts.push(nRanks >= 2 ? 'an open-ended straight draw' : 'a gutshot straight draw');
        return { parts: parts, outs: outs };
    }

    function drawText(draws, unseenCount) {
        if (!draws.parts.length) return '';
        return ' with ' + draws.parts.join(' and ') + ': ' + draws.outs + ' of the ' + unseenCount +
            ' unseen cards ' + (draws.parts.length > 1 ? 'complete one of them' : 'complete it');
    }

    var g = { phase: 'deal', deck: [], hole: [], comp: [], board: [], street: 0, pot: 0, balance: START_BALANCE, message: '', folded: false };

    function pct(x) { return Math.round(x * 100) + '%'; }

    function deal(balance) {
        var deck = freshDeck();
        return {
            phase: 'decision', deck: deck,
            hole: [deck.pop(), deck.pop()], comp: [deck.pop(), deck.pop()],
            board: [], street: 0, pot: 0, balance: balance, message: '', folded: false,
        };
    }

    function showdown() {
        var mine = evaluate(g.hole.concat(g.board));
        var theirs = evaluate(g.comp.concat(g.board));
        var d = cmp(mine, theirs);
        function bare(name) { return name.replace(/^an? /, ''); }
        if (d > 0) {
            g.balance += g.pot;
            g.message = 'Your ' + bare(handName(mine)) + ' beats the computer\'s ' + bare(handName(theirs)) + '. You win the ' + g.pot + '-chip pot.';
        } else if (d === 0) {
            g.balance += g.pot / 2;
            g.message = 'Same hand both ways: ' + handName(mine) + '. The pot is split, ' + g.pot / 2 + ' chips each.';
        } else {
            g.message = 'The computer\'s ' + bare(handName(theirs)) + ' beats your ' + bare(handName(mine)) + '. It takes the ' + g.pot + '-chip pot.';
        }
        g.phase = 'done';
    }

    function stay() {
        g.balance -= STAY;
        g.pot += STAY * 2;
        if (g.street === 0) {
            g.board = [g.deck.pop(), g.deck.pop(), g.deck.pop()];
            g.street = 1;
        } else if (g.street < 3) {
            g.board.push(g.deck.pop());
            g.street++;
        } else {
            showdown();
        }
        render();
    }

    function fold() {
        g.phase = 'done';
        g.folded = true;
        g.message = g.pot > 0
            ? 'You folded. The computer takes the ' + g.pot + '-chip pot.'
            : 'You folded before any chips went in.';
        render();
    }

    function currentOdds() {
        if (g.phase !== 'decision') return null;
        // From the player's seat the computer's two cards are unknown too, so
        // the sample space is every card they haven't seen: the undealt deck
        // plus those two.
        var unseen = g.deck.concat(g.comp);
        var odds = winChance(g.hole, g.board, unseen);
        odds.made = handName(evaluate(g.hole.concat(g.board)));
        odds.draws = g.street > 0 && g.street < 3 ? drawInfo(g.hole, g.board, unseen) : { parts: [], outs: 0 };
        odds.unseenCount = unseen.length;
        odds.needed = STAY / (g.pot + STAY * 2);
        return odds;
    }

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    function cardEl(card, hidden) {
        if (hidden) {
            var back = el('div', 'ol-card ol-card-back');
            back.setAttribute('aria-label', 'Face-down card');
            return back;
        }
        var d = el('div', 'ol-card' + (card.red ? ' ol-card-red' : ''));
        d.appendChild(el('span', 'ol-card-rank', card.label));
        d.appendChild(el('span', 'ol-card-suit', card.suit));
        return d;
    }

    function handEl(label, cards, hidden, value) {
        var wrap = el('div', 'ol-hand');
        var lab = el('div', 'ol-hand-label', label);
        if (value) lab.appendChild(el('span', 'ol-hand-value', value));
        wrap.appendChild(lab);
        var row = el('div', 'ol-cards');
        for (var i = 0; i < cards.length; i++) row.appendChild(cardEl(cards[i], hidden));
        wrap.appendChild(row);
        return wrap;
    }

    function btn(text, cls, onClick, disabled) {
        var b = el('button', cls, text);
        b.type = 'button';
        if (disabled) b.disabled = true;
        b.addEventListener('click', onClick);
        return b;
    }

    function chipsLine(label, n) {
        var d = el('div', 'ol-balance');
        d.appendChild(document.createTextNode(label + ': '));
        d.appendChild(el('b', null, String(n)));
        d.appendChild(document.createTextNode(' chips'));
        return d;
    }

    function render() {
        var table = document.getElementById('ol-table');
        table.innerHTML = '';
        if (g.phase === 'deal') {
            var betWrap = el('div', 'ol-bet');
            betWrap.appendChild(chipsLine('Balance', g.balance));
            betWrap.appendChild(btn('Deal a hand', 'btn', function () { g = deal(g.balance); render(); }, g.balance < STAY));
            if (g.balance < STAY) {
                betWrap.appendChild(btn('Start over with 1,000 chips', 'btn btn-secondary', function () { g.balance = START_BALANCE; render(); }));
            }
            betWrap.appendChild(el('div', 'ol-note', 'You and the computer each get two cards, then share five community cards. Every street costs 25 chips to stay and the computer always stays. Balance resets when you leave the page.'));
            table.appendChild(betWrap);
        } else {
            table.appendChild(handEl('Computer', g.comp, !(g.phase === 'done' && !g.folded),
                g.phase === 'done' && !g.folded ? handName(evaluate(g.comp.concat(g.board))) : 'two cards face down'));
            table.appendChild(handEl('Board', g.board, false,
                g.board.length ? STREET_NAMES[g.street] : 'no community cards yet'));
            var made = g.board.length >= 3 || g.hole.length === 2 ? handName(evaluate(g.hole.concat(g.board))) : '';
            table.appendChild(handEl('You', g.hole, false, made));
            table.appendChild(chipsLine('Pot', g.pot));
            table.appendChild(chipsLine('Balance', g.balance));
            if (g.phase === 'decision') {
                var actions = el('div', 'ol-actions');
                actions.appendChild(btn('Stay (25 chips)', 'btn', stay, g.balance < STAY));
                actions.appendChild(btn('Fold', 'btn btn-secondary', fold));
                table.appendChild(actions);
            }
            if (g.phase === 'done') {
                var res = el('div', 'ol-result');
                res.appendChild(el('div', 'ol-result-msg', g.message));
                res.appendChild(btn('New hand', 'btn', function () {
                    if (g.balance < STAY) { g = { phase: 'deal', deck: [], hole: [], comp: [], board: [], street: 0, pot: 0, balance: START_BALANCE, message: '', folded: false }; }
                    else { g = deal(g.balance); }
                    render();
                }));
                table.appendChild(res);
            }
        }

        var odds = currentOdds();
        var section = document.getElementById('ol-odds-section');
        if (!odds) { section.hidden = true; return; }
        section.hidden = false;

        var drawStr = drawText(odds.draws, odds.unseenCount);
        document.getElementById('ol-win-num').textContent = pct(odds.p);
        document.getElementById('ol-win-how').textContent = odds.exact
            ? 'No cards left to come, so all ' + odds.total + ' possible computer hands were counted from the ' + odds.unseenCount + ' cards you can\'t see: you beat ' + odds.win + ' of them, tie ' + odds.tie + ' and lose ' + (odds.total - odds.win - odds.tie) + '. You have ' + odds.made + '.'
            : 'Counted by dealing out the cards you haven\'t seen ' + odds.total.toLocaleString() + ' times: the computer\'s two cards plus the rest of the board. You won ' + pct(odds.win / odds.total) + ' of those runouts and tied ' + pct(odds.tie / odds.total) + ', and ties count as half a win. Right now you have ' + odds.made + drawStr + '.';

        document.getElementById('ol-need-num').textContent = pct(odds.needed);
        document.getElementById('ol-need-how').textContent =
            'Staying costs ' + STAY + ' chips. The pot is ' + g.pot + ' now, the computer matches your ' + STAY +
            ', so it becomes ' + (g.pot + STAY * 2) + '. ' + STAY + ' out of ' + (g.pot + STAY * 2) + ' is ' + pct(odds.needed) +
            ': win at least that often and the stay pays for itself.';

        var good = odds.p >= odds.needed;
        document.getElementById('ol-advice-title').textContent = 'Best way to play it: ' + (good ? 'stay' : 'fold');
        document.getElementById('ol-advice-how').textContent = good
            ? 'Your ' + pct(odds.p) + ' chance to win beats the ' + pct(odds.needed) + ' you need. You have ' + odds.made + drawStr + ', so the 25 chips are worth it.'
            : 'Your ' + pct(odds.p) + ' chance to win is short of the ' + pct(odds.needed) + ' you need. You have ' + odds.made + drawStr + ', so folding keeps the 25 chips for a better spot.';
    }

    render();

    // Small hook so the page can be checked by automated tests.
    window.PokerGame = {
        state: function () { return g; },
        deal: function () { g = deal(g.balance); render(); },
        stay: stay,
        fold: fold,
        evaluate: evaluate,
        winChance: winChance,
        drawInfo: drawInfo,
    };
})();
