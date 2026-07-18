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

  if (cinema === "Hiiumaa Kino") {
    return "Hiiumaa";
  }

  if (cinema === "Rakvere Teatrikino") {
    return "Rakvere";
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
