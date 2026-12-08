// Match statistics: everything the halftime and full-time panels show. The
// world records events as they happen (a shot, a completed pass, a foul); this
// class only counts and formats, so the panels never compute.
export class MatchStats {
  constructor() {
    this.reset();
  }

  reset() {
    this.shots = { home: 0, away: 0 };
    this.onTarget = { home: 0, away: 0 };
    this.possession = { home: 0, away: 0 }; // seconds with the ball
    this.passesAttempted = { home: 0, away: 0 };
    this.passesCompleted = { home: 0, away: 0 };
    this.fouls = { home: 0, away: 0 };
    this.tacklesWon = { home: 0, away: 0 };
  }

  recordShot(team, onTarget) {
    this.shots[team] += 1;
    if (onTarget) this.onTarget[team] += 1;
  }

  recordPassAttempt(team) {
    this.passesAttempted[team] += 1;
  }

  recordPassComplete(team) {
    this.passesCompleted[team] += 1;
  }

  recordFoul(team) {
    this.fouls[team] += 1;
  }

  recordTackleWon(team) {
    this.tacklesWon[team] += 1;
  }

  addPossession(team, dt) {
    if (team) this.possession[team] += dt;
  }

  possessionPercent(team) {
    const total = this.possession.home + this.possession.away;
    if (total <= 0) return 50;
    return Math.round((this.possession[team] / total) * 100);
  }

  passAccuracy(team) {
    const att = this.passesAttempted[team];
    if (att <= 0) return 100;
    return Math.round((this.passesCompleted[team] / att) * 100);
  }

  // Rows for the stats table: [label, home text, away text].
  tableRows() {
    return [
      ['TEMBAKAN', String(this.shots.home), String(this.shots.away)],
      ['KE GAWANG', String(this.onTarget.home), String(this.onTarget.away)],
      ['PENGUASAAN', `${this.possessionPercent('home')}%`, `${this.possessionPercent('away')}%`],
      ['UMPAN SUKSES', `${this.passesCompleted.home}/${this.passesAttempted.home} (${this.passAccuracy('home')}%)`, `${this.passesCompleted.away}/${this.passesAttempted.away} (${this.passAccuracy('away')}%)`],
      ['PELANGGARAN', String(this.fouls.home), String(this.fouls.away)],
      ['TEKEL BERHASIL', String(this.tacklesWon.home), String(this.tacklesWon.away)],
    ];
  }
}
