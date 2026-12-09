# Content of the TP1 page. Run by build.py (it only reads the PAGE dict).
# Math is MathJax: inline \( \), display \[ \].
# The notebook, tp1_lib.py and tp1_data.py come from coding/tp1/mission/ of the project files (built by
# teacher/build_nb.py and teacher/make_data.py there), and so does the solution notebook, offered from 9 December 2026.
# build.py packs the three files into files/tp1_mission.zip ("bundle") whenever one of them changes.
# The body of the page, content/tp-1-notes.html, is written by hand; "Viterbi live" is the widget
# tp1-viterbi (also in Sections 3.5 and 3.6 of the Lecture 3 page).
PAGE = {
 "summary_title": "The mission",
 "summary": [
  r"You are the ground station of a space probe. The probe sends pictures, and you receive the LLR of every bit it sent. A picture appears on your screen only when your decoder works.",
  r"The farther the probe, the weaker the signal: \(E_b/N_0\) is 6 dB at Jupiter, 4 dB at Saturn and 3 dB at Neptune. The energy per picture is the same whatever the code, so a code of rate \(R\) sends each bit with the energy \(E_s = R\,E_b\).",
  r"You write three decoders: ML decoding of the Hamming code with the rule (1.6) of Lecture 1, the Viterbi algorithm of Lecture 3 for the \((7,5)_8\) code, and the same algorithm with 64 states for the \((171,133)_8\) code, the size of the code that protected the pictures of Voyager.",
  r"You then measure what each idea is worth in dB: soft decisions instead of hard ones, a trellis instead of a block code, 64 states instead of 4.",
 ],
 "bundle": {"path": "files/tp1_mission.zip", "name": "The three files of the session (zip)", "folder": "TP1",
            "members": ["files/tp1_mission_student.ipynb", "files/tp1_lib.py", "files/tp1_data.py"]},
 "files": [
  {"path": "files/tp1_mission_student.ipynb", "name": "Notebook"},
  {"path": "files/tp1_lib.py", "name": "tp1_lib.py"},
  {"path": "files/tp1_data.py", "name": "tp1_data.py (recordings)"},
  {"path": "files/tp1_mission_solution.ipynb", "name": "Solution notebook, with its outputs"},
 ],
 "notes_html": "content/tp-1-notes.html",
 "contents": [
  ["1", "Before the session"],
  ["2", "Warm-up: watch the algorithm (10 minutes)"],
  ["3", "The mission, part by part"],
  ["4", "What you hand in"],
  ["5", "After the session"],
 ],
}
