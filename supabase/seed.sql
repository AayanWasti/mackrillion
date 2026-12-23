-- DEVELOPMENT ONLY. Sample questions for local testing: unverified, incomplete, and public
-- in this repository, so never use them for a real game.
-- "supabase db reset" loads this file into the local database. Do not run it on the live project.
--
-- Publishes the same seven questions for today and the next six days (Toronto dates).

select private.add_daily_game(private.today() + day, $json$[
  { "prompt": "Name a building on McMaster's campus.", "category": "Around campus", "answers": [
    { "answer": "McMaster University Student Centre", "tier": "common", "aliases": ["MUSC", "Student Centre", "Student Center"] },
    { "answer": "Burke Science Building", "tier": "uncommon", "aliases": ["BSB", "Burke"] },
    { "answer": "University Hall", "tier": "rare", "aliases": ["UH"] },
    { "answer": "Hamilton Hall", "tier": "very_rare", "aliases": ["HH"] },
    { "answer": "McMaster Museum of Art", "tier": "deep_cut", "aliases": ["MMA", "Museum of Art"] },
    { "answer": "Alumni Memorial Hall", "tier": "one_in_a_mackrillion", "aliases": ["Alumni Hall", "AMH"] } ] },
  { "prompt": "Name a McMaster library.", "category": "Study spots", "answers": [
    { "answer": "Mills Memorial Library", "tier": "common", "aliases": ["Mills", "Mills Library"] },
    { "answer": "Thode Library", "tier": "uncommon", "aliases": ["Thode", "H.G. Thode Library"] },
    { "answer": "Health Sciences Library", "tier": "rare", "aliases": ["HSL"] },
    { "answer": "Innis Library", "tier": "one_in_a_mackrillion", "aliases": ["Innis"] } ] },
  { "prompt": "Name a McMaster student residence.", "category": "Campus life", "answers": [
    { "answer": "Brandon Hall", "tier": "common", "aliases": ["Brandon"] },
    { "answer": "Hedden Hall", "tier": "uncommon", "aliases": ["Hedden"] },
    { "answer": "Les Prince Hall", "tier": "rare", "aliases": ["Les Prince", "LPH"] },
    { "answer": "Whidden Hall", "tier": "deep_cut", "aliases": ["Whidden"] } ] },
  { "prompt": "Name a McMaster faculty.", "category": "Across campus", "answers": [
    { "answer": "Engineering", "tier": "common", "aliases": ["Eng", "Faculty of Engineering"] },
    { "answer": "Science", "tier": "common", "aliases": ["Sci", "Faculty of Science"] },
    { "answer": "Health Sciences", "tier": "uncommon", "aliases": ["Health Sci", "FHS", "Faculty of Health Sciences"] },
    { "answer": "Business", "tier": "rare", "aliases": ["DeGroote", "DeGroote School of Business"] },
    { "answer": "Social Sciences", "tier": "very_rare", "aliases": ["Soc Sci", "Faculty of Social Sciences"] },
    { "answer": "Humanities", "tier": "deep_cut", "aliases": ["Hum", "Faculty of Humanities"] } ] },
  { "prompt": "Name a sport played by a McMaster team.", "category": "Game day", "answers": [
    { "answer": "Basketball", "tier": "common", "aliases": ["Bball"] },
    { "answer": "Football", "tier": "common" },
    { "answer": "Volleyball", "tier": "uncommon" },
    { "answer": "Rugby", "tier": "rare" },
    { "answer": "Wrestling", "tier": "very_rare" },
    { "answer": "Water polo", "tier": "one_in_a_mackrillion" } ] },
  { "prompt": "Name a community in or near Hamilton.", "category": "Off campus", "answers": [
    { "answer": "Westdale", "tier": "common", "aliases": ["Westdale Village"] },
    { "answer": "Dundas", "tier": "uncommon" },
    { "answer": "Ancaster", "tier": "rare" },
    { "answer": "Stoney Creek", "tier": "very_rare" },
    { "answer": "Ainslie Wood", "tier": "deep_cut" } ] },
  { "prompt": "Name another Ontario university.", "category": "Rivals", "answers": [
    { "answer": "University of Toronto", "tier": "common", "aliases": ["U of T", "UofT", "Toronto"] },
    { "answer": "Western University", "tier": "common", "aliases": ["Western", "UWO"] },
    { "answer": "Queen's University", "tier": "uncommon", "aliases": ["Queen's"] },
    { "answer": "University of Guelph", "tier": "rare", "aliases": ["Guelph"] },
    { "answer": "Brock University", "tier": "very_rare", "aliases": ["Brock"] },
    { "answer": "Lakehead University", "tier": "one_in_a_mackrillion", "aliases": ["Lakehead"] } ] }
]$json$, true)
from generate_series(0, 6) as day;
