export function cityForCinema(cinema) {
  if (!cinema) {
    return "";
  }

  if (["Artis", "Cinamon Kosmos", "Kino Sõprus"].includes(cinema)) {
    return "Tallinn";
  }

  if (cinema === "Viimsi Kino") {
    return "Viimsi";
  }

  if (cinema === "Elektriteater") {
    return "Tartu";
  }

  if (cinema === "Kino Koit") {
    return "Tõrva";
  }

  if (cinema === "Kino Kannel") {
    return "Võru";
  }

  if (cinema === "Hiiumaa Kino") {
    return "Kärdla";
  }

  if (cinema === "Rakvere Teatrikino") {
    return "Rakvere";
  }

  if (cinema === "Haapsalu Kultuurikeskus") {
    return "Haapsalu";
  }

  if (cinema === "Thule Kino") {
    return "Kuressaare";
  }

  const cinemaCityMap = [
    ["Astri", "Narva"],
    ["Eeden", "Tartu"],
    ["Jõhvi", "Jõhvi"],
    ["Keila", "Keila"],
    ["Kristiine", "Tallinn"],
    ["Lõunakeskus", "Tartu"],
    ["Mustamäe", "Tallinn"],
    ["Plaza", "Tallinn"],
    ["Pärnu", "Pärnu"],
    ["Saaremaa", "Kuressaare"],
    ["Solaris", "Tallinn"],
    ["Tasku", "Tartu"],
    ["Viljandi", "Viljandi"],
    ["Ülemiste", "Tallinn"],
  ];
  const match = cinemaCityMap.find(([name]) => cinema.includes(name));

  return match?.[1] ?? "";
}
