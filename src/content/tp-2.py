# Content of the TP2 page. Run by build.py (it only reads the PAGE dict).
# Math is MathJax: inline \( \), display \[ \]. Macros are in build.py.
# The notebook, tp2_lib.py and tp2_data.py come from coding/tp2/mission/ of the project files (built by
# teacher/build_nb.py and teacher/make_data.py there); the solution notebook is not in this repository.
# build.py packs the three files into files/tp2_mission.zip ("bundle") whenever one of them changes.
# The body of the page, content/tp-2-notes.html, is written by hand; "Scratch the QR" is the widget tp2-scratch:
# a real QR code (the writer of tp2_lib.py in JavaScript) to paint on, with a phone as the judge.
# Section 3, "What is where on a QR code" (the plans of versions 2-H and 6-H, the format and its code), is generated
# from tp2_lib.py: it says nothing that a question of the notebook asks.
# Letters of Lecture 4: the message polynomial f, the points z_i, the error locator E, the polynomial Q, t errors,
# s erasures, 2t + s <= n - k. The page gives no answer to a question of the notebook.
PAGE = {
 "summary_title": "The mission",
 "summary": [
  r"A QR code is a Reed&ndash;Solomon code that you can see. Its text is cut into blocks of bytes, each block becomes a codeword of a Reed&ndash;Solomon code over \(\FF_{256}\), and each byte is printed as eight small squares, the <em>modules</em>.",
  r"Today you write the decoder that a phone runs when it reads one, and then you do better than your phone. Three damaged codes arrived on your desk, and they are real QR codes: a torn ticket, a coffee stain and a scratched sticker. Your phone reads one of the three. Your functions will read all three.",
  r"You build the field \(\FF_{256}\) of QR codes yourself, then write the decoders of Lecture 4: erasures by Lagrange's formula (Section 4.5), errors by the Berlekamp&ndash;Welch algorithm (Section 4.6), and both together.",
  r"Your phone is part of the experiment: it reads a QR code that your own functions wrote, and you measure how many wrong bytes its decoder corrects.",
 ],
 "bundle": {"path": "files/tp2_mission.zip", "name": "The three files of the session (zip)", "folder": "TP2",
            "members": ["files/tp2_mission_student.ipynb", "files/tp2_lib.py", "files/tp2_data.py"]},
 "files": [
  {"path": "files/tp2_mission_student.ipynb", "name": "Notebook"},
  {"path": "files/tp2_lib.py", "name": "tp2_lib.py"},
  {"path": "files/tp2_data.py", "name": "tp2_data.py (the three damaged codes)"},
 ],
 "notes_html": "content/tp-2-notes.html",
 "contents": [
  ["1", "Before the session"],
  ["2", "Scratch a QR code (5 minutes)"],
  ["3", "What is where on a QR code"],
  ["4", "The mission, part by part"],
  ["5", "What you hand in"],
  ["6", "After the session"],
 ],
}
