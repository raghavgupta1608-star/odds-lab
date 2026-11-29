/* Odds Lab blackjack: play money, exact odds counted from the unseen cards. */
(function () {
    'use strict';

    var SUITS = [
        { suit: '♠', red: false },
        { suit: '♥', red: true },
        { suit: '♦', red: true },
        { suit: '♣', red: false },
    ];
    var RANK_LABELS = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
    var START_BALANCE = 1000;
    var BETS = [10, 25, 50, 100];

    function freshDeck() {
        var deck = [];
        for (var rank = 1; rank <= 13; rank++) {
            for (var s = 0; s < SUITS.length; s++) {
                deck.push({ rank: rank, label: RANK_LABELS[rank] || String(rank), suit: SUITS[s].suit, red: SUITS[s].red });
            }
        }
        for (var i = deck.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = deck[i]; deck[i] = deck[j]; deck[j] = t;
        }
        return deck;
    }

    function handValue(cards) {
        var total = 0, aces = 0;
        for (var i = 0; i < cards.length; i++) {
            var c = cards[i];
            if (c.rank === 1) { total += 11; aces++; } else { total += Math.min(c.rank, 10); }
        }
        while (total > 21 && aces > 0) { total -= 10; aces--; }
        return { total: total, soft: aces > 0 };
    }

    function addValue(v, rank) {
        if (rank === 1) {
            if (v.total + 11 <= 21) return { total: v.total + 11, soft: true };
            return { total: v.total + 1, soft: v.soft };
        }
        var total = v.total + Math.min(rank, 10);
        var soft = v.soft;
        if (total > 21 && soft) { total -= 10; soft = false; }
        return { total: total, soft: soft };
    }

    function rankCounts(deck) {
        var counts = new Array(14).fill(0);
        for (var i = 0; i < deck.length; i++) {
            var c = deck[i];
            counts[c.rank === 1 ? 1 : Math.min(c.rank, 10)]++;
        }
        return counts;
    }

    // Exact bust count for one hit: simulate drawing every remaining card.
    function bustOnHit(hand, deck) {
        var bust = 0, minRank = null;
        for (var i = 0; i < deck.length; i++) {
            var c = deck[i];
            var v = addValue(handValue(hand), c.rank);
            if (v.total > 21) {
                bust++;
                var r = Math.min(c.rank, 10);
                if (minRank === null || r < minRank) minRank = r;
            }
        }
        return { bust: bust, total: deck.length, minRank: minRank };
    }

    // Exact distribution of the dealer's final totals, playing "stand on all 17"
    // over the remaining rank counts. Weighted recursion over every draw sequence.
    function dealerDist(counts, v) {
        var total = v.total, soft = v.soft;
        if (total > 21) {
            if (soft) { total -= 10; soft = false; } else { return { bust: 1 }; }
        }
        if (total >= 17) { var r = {}; r[total] = 1; return r; }
        var n = counts.reduce(function (a, b) { return a + b; }, 0);
        var out = {};
        for (var r2 = 1; r2 <= 10; r2++) {
            if (!counts[r2]) continue;
            var w = counts[r2] / n;
            counts[r2]--;
            var sub = dealerDist(counts, addValue({ total: total, soft: soft }, r2));
            counts[r2]++;
            for (var k in sub) out[k] = (out[k] || 0) + w * sub[k];
        }
        return out;
    }

    // Exact win/push/lose if the player stands, summing over every hole card the
    // dealer can hold. Dealer peeked, so blackjack hole cards are excluded.
    function standOdds(playerTotal, upRank, deck) {
        var counts = rankCounts(deck);
        var up = Math.min(upRank, 10);
        var n = deck.length;
        var win = 0, push = 0, lose = 0, dealerBust = 0, included = 0;
        for (var h = 1; h <= 10; h++) {
            if (!counts[h]) continue;
            var dealerBJ = (up === 10 && h === 1) || (up === 1 && h === 10);
            if (dealerBJ) continue; // dealer checked, the hand would already be over
            var w = counts[h] / n;
            included += w;
            counts[h]--;
            var start = addValue({ total: 0, soft: false }, upRank === 1 ? 1 : up);
            start = addValue(start, h);
            var dist = dealerDist(counts, start);
            counts[h]++;
            var dWin = 0, dPush = 0, dLose = 0;
            for (var k in dist) {
                if (k === 'bust') { dWin += dist[k]; dealerBust += w * dist[k]; }
                else if (Number(k) < playerTotal) dWin += dist[k];
                else if (Number(k) === playerTotal) dPush += dist[k];
                else dLose += dist[k];
            }
            win += w * dWin; push += w * dPush; lose += w * dLose;
        }
        return { win: win / included, push: push / included, lose: lose / included, dealerBust: dealerBust / included };
    }

    function deal(balance, bet) {
        var deck = freshDeck();
        var player = [deck.pop(), deck.pop()];
        var dealer = [deck.pop(), deck.pop()];
        var pv = handValue(player);
        var dv = handValue(dealer);
        var up = Math.min(dealer[0].rank, 10);
        var peeks = up === 10 || dealer[0].rank === 1;
        var state = { phase: 'player', deck: deck, player: player, dealer: dealer, balance: balance - bet, bet: bet, doubled: false, message: '', canDouble: balance - bet >= bet };
        if (dv.total === 21 && peeks) {
            state.phase = 'done';
            if (pv.total === 21) { state.balance += bet; state.message = 'Both have blackjack. Push, your bet comes back.'; }
            else { state.message = 'Dealer has blackjack. You lose the bet.'; }
            return state;
        }
        if (pv.total === 21) {
            state.phase = 'done';
            state.balance += bet + Math.floor(bet * 1.5);
            state.message = 'Blackjack! It pays 3 to 2, so this ' + bet + ' bet returns ' + (bet + Math.floor(bet * 1.5)) + ' chips.';
            return state;
        }
        return state;
    }

    var g = { phase: 'bet', deck: [], player: [], dealer: [], balance: START_BALANCE, bet: BETS[1], doubled: false, message: '', canDouble: false };

    function pct(x) { return (Math.round(x * 1000) / 10) + '%'; }

    function currentOdds() {
        if (g.phase !== 'player') return null;
        // From the player's seat the dealer's hole card is unknown too, so the
        // sample space is every card they haven't seen: the undealt deck plus
        // the hole card.
        var unknowns = g.deck.concat([g.dealer[1]]);
        var pv = handValue(g.player);
        return { pv: pv, hit: bustOnHit(g.player, unknowns), stand: standOdds(pv.total, g.dealer[0].rank, unknowns) };
    }

    function settle(s) {
        var deck = s.deck.slice();
        var dealer = s.dealer.slice();
        while (handValue(dealer).total < 17) dealer.push(deck.pop());
        var pv = handValue(s.player);
        var dv = handValue(dealer);
        var stake = s.doubled ? s.bet * 2 : s.bet;
        var balance = s.balance;
        var message = '';
        if (dv.total > 21) { balance += stake * 2; message = 'Dealer draws to ' + dv.total + ' and busts. You win ' + stake + ' chips.'; }
        else if (dv.total < pv.total) { balance += stake * 2; message = 'Your ' + pv.total + ' beats the dealer\'s ' + dv.total + '. You win ' + stake + ' chips.'; }
        else if (dv.total === pv.total) { balance += stake; message = 'Both at ' + pv.total + '. Push, your bet comes back.'; }
        else { message = 'Dealer\'s ' + dv.total + ' beats your ' + pv.total + '. You lose the bet.'; }
        g = { phase: 'done', deck: deck, player: s.player, dealer: dealer, balance: balance, bet: s.bet, doubled: s.doubled, message: message, canDouble: false };
        render();
    }

    function hit() {
        var deck = g.deck.slice();
        var card = deck.pop();
        var player = g.player.concat([card]);
        var pv = handValue(player);
        if (pv.total > 21) {
            g = { phase: 'done', deck: deck, player: player, dealer: g.dealer, balance: g.balance, bet: g.bet, doubled: g.doubled, message: card.label + ' puts you at ' + pv.total + '. Bust, you lose the bet.', canDouble: false };
            render();
        } else if (g.doubled) {
            settle({ phase: g.phase, deck: deck, player: player, dealer: g.dealer, balance: g.balance, bet: g.bet, doubled: g.doubled, message: '', canDouble: false });
        } else {
            g = { phase: g.phase, deck: deck, player: player, dealer: g.dealer, balance: g.balance, bet: g.bet, doubled: g.doubled, message: '', canDouble: false };
            render();
        }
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

    function handEl(label, cards, hiddenHole, value) {
        var wrap = el('div', 'ol-hand');
        var lab = el('div', 'ol-hand-label', label);
        lab.appendChild(el('span', 'ol-hand-value', value));
        wrap.appendChild(lab);
        var row = el('div', 'ol-cards');
        for (var i = 0; i < cards.length; i++) row.appendChild(cardEl(cards[i], hiddenHole && i === 1));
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

    function render() {
        var table = document.getElementById('ol-table');
        table.innerHTML = '';
        if (g.phase === 'bet') {
            var betWrap = el('div', 'ol-bet');
            var bal = el('div', 'ol-balance');
            bal.appendChild(document.createTextNode('Balance: '));
            bal.appendChild(el('b', null, String(g.balance)));
            bal.appendChild(document.createTextNode(' chips'));
            betWrap.appendChild(bal);
            var row = el('div', 'ol-bet-row');
            BETS.forEach(function (b) {
                row.appendChild(btn(String(b), 'ol-chip' + (g.bet === b ? ' ol-chip-on' : ''), function () {
                    g.bet = b; render();
                }, b > g.balance));
            });
            betWrap.appendChild(row);
            betWrap.appendChild(btn('Deal', 'btn', function () { g = deal(g.balance, g.bet); render(); }, g.bet > g.balance));
            if (g.balance < BETS[0]) {
                betWrap.appendChild(btn('Start over with 1,000 chips', 'btn btn-secondary', function () { g.balance = START_BALANCE; render(); }));
            }
            betWrap.appendChild(el('div', 'ol-note', 'Odds appear here once the cards are dealt. Balance resets when you leave the page.'));
            table.appendChild(betWrap);
        } else {
            table.appendChild(handEl('Dealer', g.dealer, g.phase === 'player',
                g.phase === 'player' ? 'showing ' + handValue([g.dealer[0]]).total : String(handValue(g.dealer).total)));
            var pv0 = handValue(g.player);
            table.appendChild(handEl('You', g.player, false, String(pv0.total) + (pv0.soft ? ' soft' : '')));
            if (g.phase === 'player') {
                var actions = el('div', 'ol-actions');
                if (g.doubled) {
                    actions.appendChild(btn('Draw your one card', 'btn', hit));
                } else {
                    actions.appendChild(btn('Hit', 'btn', hit));
                    actions.appendChild(btn('Stand', 'btn', function () { settle(g); }));
                    actions.appendChild(btn('Double', 'btn btn-secondary', function () {
                        g.balance = g.balance - g.bet; g.doubled = true; g.canDouble = false; render();
                    }, !g.canDouble));
                }
                table.appendChild(actions);
            }
            if (g.phase === 'done') {
                var res = el('div', 'ol-result');
                res.appendChild(el('div', 'ol-result-msg', g.message));
                var bal2 = el('div', 'ol-balance');
                bal2.appendChild(document.createTextNode('Balance: '));
                bal2.appendChild(el('b', null, String(g.balance)));
                bal2.appendChild(document.createTextNode(' chips'));
                res.appendChild(bal2);
                res.appendChild(btn('New hand', 'btn', function () {
                    g.phase = 'bet'; g.player = []; g.dealer = []; g.doubled = false; g.message = ''; render();
                }));
                table.appendChild(res);
            }
        }

        var odds = currentOdds();
        var oddsSection = document.getElementById('ol-odds-section');
        if (!odds) { oddsSection.hidden = true; return; }
        oddsSection.hidden = false;
        document.getElementById('ol-bust-num').textContent = odds.hit.bust === 0 ? '0%' : pct(odds.hit.bust / odds.hit.total);
        document.getElementById('ol-bust-how').textContent = odds.hit.bust === 0
            ? (odds.pv.soft
                ? 'You cannot bust this hand with one card. It is soft, so an ace can drop from 11 back to 1 and keep you alive.'
                : 'You cannot bust this hand with one card. Even the biggest card in the deck keeps you at 21 or under.')
            : odds.hit.bust + ' of the ' + odds.hit.total + ' cards you haven\'t seen are a ' + odds.hit.minRank + ' or higher, and any of them puts you over 21. ' + odds.hit.bust + ' out of ' + odds.hit.total + ' is ' + pct(odds.hit.bust / odds.hit.total) + '.';
        document.getElementById('ol-win-num').textContent = pct(odds.stand.win);
        document.getElementById('ol-win-how').textContent =
            'Push ' + pct(odds.stand.push) + ', lose ' + pct(odds.stand.lose) + '. The dealer busts ' + pct(odds.stand.dealerBust) +
            ' of the time from this up card. We count every way the dealer\'s hidden card and the cards they can draw from the ' +
            odds.hit.total + ' you haven\'t seen can play out until they reach 17 or go over, and add up how each one ends for your ' +
            odds.pv.total + '.';
    }

    render();
})();
