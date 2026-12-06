//! B7 · Differentialtest der Netz-Kodierung: Rust-Kern (`skcore::encode`) gegen
//! `packages/bots/src/netz/encode.ts`. Erweiterung von `Schafkopf_ML/difftest` (Richtung B), liegt
//! im App-Repo und baut gegen `skcore` aus dem Forschungsprojekt (Pfad setzt `run.sh`).
//!
//! `netzdiff <spiele> <seed>` erzeugt Zufallspartien mit offizieller Ansage und Spritze und schreibt
//! je Partie eine JSON-Zeile: Seed, Geber, Hände, Aktionen mit Sitz und dazu bei jedem Kartenzug
//! (und bei der Spritzenfrage an den Ausspieler vor der ersten Karte) die Kodierung des Spiel-Netzes
//! aus Sicht des Sitzes am Zug, dünn besetzt als [[Index, Wert], …], sowie die legale Maske im
//! normalisierten Kartenraum. `check.ts` spielt die Partien in der App nach und vergleicht.
//!
//! Spritze: Die App lässt Kontra nur vor der ersten Karte zu, und Bots werden nur am Zug gefragt;
//! deshalb darf hier nur der Ausspieler im ersten Fenster spritzen, alle anderen sagen „keine“.

use skcore::encode::{PLAY_DIM, permute_mask};
use skcore::state::{A_CONTRACT, A_NO_SPRITZE, A_SPRITZE, A_WEITER, A_YIELD, NONE};
use skcore::*;
use std::fmt::Write as _;
use std::io::{BufWriter, Write};

/// Wie `gen-official`: weiter/aufgeben und Rufspiel-Ansagen je mit Wahrscheinlichkeit 1/2.
fn pick_biased(rng: &mut Rng, m: u64) -> u8 {
    let passive = m & ((1 << A_WEITER) | (1 << A_YIELD));
    if passive != 0 && m.count_ones() > 1 && rng.below(2) == 0 {
        return rng.pick_bit(passive) as u8;
    }
    let ruf = m & (0b111 << A_CONTRACT);
    if ruf != 0 && rng.below(2) == 0 {
        return rng.pick_bit(ruf) as u8;
    }
    rng.pick_bit(m) as u8
}

fn sparse(s: &State, seat: u8, buf: &mut [f32], out: &mut String) {
    s.encode_play(seat, true, buf);
    out.push('[');
    let mut first = true;
    for (i, &v) in buf.iter().enumerate() {
        if v != 0.0 {
            if !first {
                out.push(',');
            }
            first = false;
            // `{:?}` gibt f32 kürzest und verlustfrei aus.
            write!(out, "[{i},{v:?}]").unwrap();
        }
    }
    out.push(']');
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let n: u64 = args.first().map_or(1000, |a| a.parse().unwrap());
    let seed: u64 = args.get(1).map_or(1, |a| a.parse().unwrap());
    let rules = Rules::default();
    let mut rng = Rng::from_u64(seed);
    let out = std::io::stdout();
    let mut w = BufWriter::new(out.lock());
    let mut buf = vec![0f32; PLAY_DIM];
    let mut g = 0u64;
    while g < n {
        let dealer = (g % 4) as u8;
        let sd: Seed = [rng.next_u32(), rng.next_u32(), rng.next_u32(), rng.next_u32()];
        let mut s = State::deal(rules, sd, dealer);
        let hands = s.hands;
        let mut steps = String::new();
        while !s.is_over() {
            let m = s.legal();
            let seat = s.turn;
            let mut enc = String::new();
            let mut nmask = 0u64;
            let a = match s.phase {
                Phase::Spritze => {
                    let first = s.n_played == 0 && seat == s.leader_seat();
                    if first {
                        sparse(&s, seat, &mut buf, &mut enc);
                        if rng.below(2) == 0 { A_SPRITZE } else { A_NO_SPRITZE }
                    } else {
                        A_NO_SPRITZE
                    }
                }
                Phase::Spiel => {
                    sparse(&s, seat, &mut buf, &mut enc);
                    nmask = permute_mask(m, &s.perm(true));
                    rng.pick_bit(m) as u8
                }
                _ => pick_biased(&mut rng, m),
            };
            if !steps.is_empty() {
                steps.push(',');
            }
            if enc.is_empty() {
                write!(steps, "[{a},{seat},{m}]").unwrap();
            } else {
                write!(steps, "[{a},{seat},{m},{nmask},{enc}]").unwrap();
            }
            s.apply(a);
        }
        let o = s.outcome().unwrap();
        if o.passed {
            continue;
        }
        g += 1;
        let c = o.contract.unwrap();
        writeln!(
            w,
            "{{\"seed\":[{},{},{},{}],\"dealer\":{dealer},\"hands\":[{},{},{},{}],\"declarer\":{},\"partner\":{},\"contract\":[{},{},{}],\"spritze\":{},\"steps\":[{steps}]}}",
            sd[0], sd[1], sd[2], sd[3], hands[0], hands[1], hands[2], hands[3],
            o.declarer, if o.partner == NONE { 4 } else { o.partner },
            c.kind as u8, c.suit, c.tout,
            if o.spritze == NONE { 4 } else { o.spritze },
        )
        .unwrap();
    }
}
