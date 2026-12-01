(() => {
  const meta = document.querySelector('meta[name="cup-api"]');
  const endpoint = new URL("/api/cup/pubblico", meta?.content || window.location.origin);
  const response = fetch(endpoint, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(8000) })
    .then((result) => {
      if (!result.ok) throw new Error("Risultati indisponibili");
      return result.json();
    }).catch(() => null);

  const eventTypes = {
    goal: ["Gol", "goal"],
    penalty: ["Gol su rigore", "goal"],
    own_goal: ["Autogol", "goal"],
    yellow: ["Ammonizione", "yellow"],
    red: ["Espulsione", "red"],
    second_yellow: ["Seconda ammonizione", "red"],
  };

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function rosterLink(team, name, player) {
    const link = node("a", name);
    const url = new URL("rose.html", location.href);
    url.searchParams.set("squadra", team);
    if (player) url.searchParams.set("giocatore", player);
    url.hash = player ? "statistiche" : team;
    link.href = url.href;
    return link;
  }

  function teamCrest(id, team) {
    const tile = node("span", undefined, "match-sheet-crest");
    if (team?.crest === false) {
      tile.textContent = team.initials;
      tile.setAttribute("aria-hidden", "true");
    } else {
      const image = node("img");
      image.src = "assets/" + id + ".webp";
      image.alt = "";
      image.width = image.height = 36;
      tile.append(image);
    }
    return tile;
  }

  function scoreTeam(id, team) {
    const link = rosterLink(id, team?.name ?? id);
    link.className = "match-sheet-team";
    link.prepend(teamCrest(id, team));
    return link;
  }

  function scoreboard(report, teams) {
    const board = node("div", undefined, "match-sheet-board");
    const scores = node("div", undefined, "match-sheet-scores");
    scores.append(node("p", "Risultato finale", "match-sheet-score-label"),
      node("strong", report.score.join("–"), "match-sheet-score"));
    if (report.halfTime) scores.append(node("p", "Primo tempo " + report.halfTime.join("–"), "match-sheet-parziale"));
    if (report.penalties) scores.append(node("p", "Rigori " + report.penalties.join("–"), "match-sheet-parziale"));
    const [home, away] = report.teams;
    board.append(scoreTeam(home, teams[home]), scores, scoreTeam(away, teams[away]));
    return board;
  }

  function eventRow(event, teams) {
    const row = node("tr");
    const minute = (event.approximateMinute ? "≈ " : "") + event.minute
      + (event.stoppage ? "+" + event.stoppage : "") + "′";
    const [label, colour] = eventTypes[event.kind] ?? ["Evento", ""];
    const person = rosterLink(event.team, event.playerName, event.player);
    person.className = "match-sheet-player";
    const description = node("td", undefined, "match-sheet-event-description");
    description.append(person);
    if (event.kind === "own_goal") {
      description.append(node("span", teams[event.team]?.name ?? event.team, "match-sheet-assist"));
    }
    if (event.assistName) {
      const assist = node("span", "Assist ", "match-sheet-assist");
      assist.append(rosterLink(event.team, event.assistName, event.assist));
      description.append(assist);
    }
    const kind = node("td");
    kind.append(node("span", label, "match-sheet-kind" + (colour ? " match-sheet-kind-" + colour : "")));
    row.append(node("td", minute, "match-sheet-minute"), description, kind);
    return row;
  }

  function teamEvents(id, teams, events, periodLabel) {
    const lane = node("div", undefined, "match-sheet-lane");
    const teamName = teams[id]?.name ?? id;
    const title = node("h5", teamName, "match-sheet-lane-title");
    title.prepend(teamCrest(id, teams[id]));
    lane.append(title);

    const table = node("table", undefined, "match-sheet-events");
    table.setAttribute("aria-label", teamName + " · " + periodLabel);
    const headers = table.createTHead().insertRow();
    for (const label of ["Min.", "Giocatore", "Evento"]) {
      const header = node("th", label);
      header.scope = "col";
      if (label === "Min.") header.setAttribute("aria-label", "Minuto");
      headers.append(header);
    }
    const body = table.createTBody();
    if (!events.length) {
      lane.classList.add("match-sheet-lane-empty");
      const empty = node("td", "Nessun evento.", "match-sheet-lane-note");
      empty.colSpan = headers.cells.length;
      body.insertRow().append(empty);
    }
    body.append(...events.map((event) => eventRow(event, teams)));
    lane.append(table);
    return lane;
  }

  function details(report) {
    const teams = tournament.teams;
    const panel = node("details", undefined, "cup-match-details");
    const summary = node("summary", undefined, "match-sheet-toggle");
    const icon = node("span", undefined, "match-sheet-chevron");
    icon.setAttribute("aria-hidden", "true");
    summary.append(node("span", "Tabellino"), icon);
    summary.setAttribute("aria-label", "Tabellino " + report.teams.map((id) => teams[id]?.name ?? id).join(" – "));
    const content = node("div", undefined, "match-sheet-content");
    content.append(scoreboard(report, teams));
    const byTime = [...report.events].sort((a, b) => a.fraction - b.fraction
      || a.minute - b.minute || (a.stoppage ?? 0) - (b.stoppage ?? 0));
    if (byTime.some((event) => event.approximateMinute)) {
      content.append(node("p", "Il simbolo ≈ indica un minuto indicativo.", "match-sheet-empty"));
    }
    if (!byTime.length) content.append(node("p", "Nessun evento registrato.", "match-sheet-empty"));
    for (const [fraction, label] of [[1, "Primo tempo"], [2, "Secondo tempo"]]) {
      const period = byTime.filter((event) => event.fraction === fraction);
      if (!period.length) continue;
      const group = node("section", undefined, "match-sheet-period");
      const lanes = node("div", undefined, "match-sheet-lanes");
      // Credit an own goal to the opponent while keeping the player's own roster link.
      for (const id of report.teams) {
        const forTeam = period.filter((event) => event.kind === "own_goal" ? event.team !== id : event.team === id);
        lanes.append(teamEvents(id, teams, forTeam, label));
      }
      group.append(node("h4", label), lanes);
      content.append(group);
    }
    panel.append(summary, content);
    return panel;
  }

  window.cupPublic = { response, details };
})();
