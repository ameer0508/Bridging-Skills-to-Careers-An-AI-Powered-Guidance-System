"""
Parsing tests built from small synthetic resumes of Indian engineering students, written as
plain text. All names, institutions and contact details are fictional.

Covers: programming-language lists inside a skills block, projects written back to back without
blank lines, Indian phone numbers, education branch / years / grade, achievements sections, and
that nothing is invented (no default degree, no default spoken language).
"""
import io

import pytest

from app.resume_intelligence.education_parser import EducationParser
from app.resume_intelligence.parser_pipeline import ResumeIntelligencePipeline
from app.resume_intelligence.project_parser import ProjectParser
from app.resume_intelligence.section_classifier import SectionClassifier


def _parse(text):
    return ResumeIntelligencePipeline.execute("resume.txt", text).model_dump()


def _skill_names(data):
    return [s["name"] for s in data["skills"]]


def _spoken(data):
    return [language["value"] for language in data["languages"]]


def _value(entity):
    return entity["value"] if entity else None


# --- Fixtures -----------------------------------------------------------------------

ROHAN = """Rohan Verma
rohan.verma@example.com | +91 98765 43210 | Pune, Maharashtra
github.com/rohanv

Education
B.Tech in Computer Science and Engineering
Example Institute of Technology, Pune | 2021 - 2025
CGPA: 8.62/10
Class XII (CBSE), Example Public School, Pune | 2021 | Percentage: 87%

Technical Skills
Languages: Java, Python, C++
Frameworks: React, Spring Boot
Tools: Git, Docker

Projects
Campus Marketplace | React, Node.js, MongoDB
• Built a marketplace for students to buy and sell used books.
• Added JWT authentication and image uploads.
Smart Attendance System | Python, OpenCV
• Implemented face recognition based attendance for classrooms.
• Exported attendance reports to Excel for faculty.
Weather Dashboard (2023)
• Fetched forecasts from a public API and charted them.

Achievements
• Winner, Smart India Hackathon 2024 (software edition)
• Solved 400+ problems on LeetCode
"""

ANANYA = """Ananya Iyer
ananya.iyer@example.com
Phone: 09876543210

SKILLS
Programming Languages: C, Python, JavaScript
Tools: VS Code, Git

PROJECTS
Expense Tracker – Flask, SQLite
- Tracks monthly spending with category-wise charts.
- Deployed on a free hosting tier.
Plant Disease Detection – TensorFlow, Python
- Trained a CNN on leaf images to classify diseases.

EDUCATION
Bachelor of Engineering - Electronics and Communication Engineering
Example College of Engineering, Chennai
2022 – Present | CGPA 8.62

LANGUAGES KNOWN
English, Tamil (Native), Hindi

AWARDS
Best Paper Award, National Student Conference on Signal Processing 2024
Merit scholarship for academic excellence
"""

KABIR = """Kabir Singh
kabir.singh@example.com | +91-9876543210

Education
Example University, Delhi
Information Technology, Expected 2025, 8.1 CGPA

Skills
Languages: Java, Kotlin, SQL
"""


# --- a. "Languages:" inside a skills block -------------------------------------------------------


def test_languages_line_inside_skills_block_stays_skills():
    data = _parse(ROHAN)
    names = _skill_names(data)
    for expected in ("Java", "Python", "C++", "React", "Spring Boot", "Git", "Docker"):
        assert expected in names
    assert _spoken(data) == [], "programming languages are not spoken languages"


def test_languages_label_does_not_start_a_new_section():
    sections = SectionClassifier.classify_sections(ROHAN)
    assert "languages" not in sections
    assert "Frameworks: React, Spring Boot" in sections["skills"], "lines after the label stay in the skills block"
    assert "Tools: Git, Docker" in sections["skills"]


@pytest.mark.parametrize("label", ["Languages", "Programming Languages", "Frameworks", "Tools", "Coding Languages"])
def test_skill_sub_labels_are_skills(label):
    text = f"Meera Nair\nmeera@example.com\n\nSkills\n{label}: Java, Python, C++\nDatabases: MySQL\n"
    data = _parse(text)
    assert {"Java", "Python", "C++", "MySQL"} <= set(_skill_names(data))
    assert _spoken(data) == []


def test_programming_languages_under_a_languages_label_outside_skills_are_skills():
    data = _parse("Dev Patel\ndev@example.com\nLanguages: Java, Python, C++\n")
    assert {"Java", "Python", "C++"} <= set(_skill_names(data))
    assert _spoken(data) == []


def test_spoken_languages_section_is_still_read():
    data = _parse(ANANYA)
    assert _spoken(data) == ["English", "Hindi", "Tamil"]
    assert {"C", "Python", "JavaScript", "Git"} <= set(_skill_names(data))
    assert not {"English", "Tamil", "Hindi"} & set(_skill_names(data))


def test_spoken_languages_inside_skills_block_go_to_languages():
    text = "Riya Das\nriya@example.com\n\nSkills\nLanguages: Java, Python\nLanguages: English, Bengali\n"
    data = _parse(text)
    assert _spoken(data) == ["English", "Bengali"]
    assert {"Java", "Python"} <= set(_skill_names(data))


# --- b. projects without blank lines between them --------------------------------------------------


def test_back_to_back_projects_are_split_with_their_own_bullets():
    projects = _parse(ROHAN)["projects"]
    assert [p["name"]["value"] for p in projects] == ["Campus Marketplace", "Smart Attendance System", "Weather Dashboard"]

    marketplace, attendance, weather = projects
    assert [t["value"] for t in marketplace["technologies"]] == ["React", "Node.js", "MongoDB"]
    assert [t["value"] for t in attendance["technologies"]] == ["Python", "OpenCV"]
    assert any("JWT" in c["value"] for c in marketplace["contributions"])
    assert all("JWT" not in c["value"] for c in attendance["contributions"])
    assert any("Excel" in c["value"] for c in attendance["contributions"])
    assert all("Excel" not in c["value"] for c in marketplace["contributions"] + weather["contributions"])
    assert len(weather["contributions"]) == 1


def test_dash_separated_titles_split_projects():
    projects = _parse(ANANYA)["projects"]
    assert [p["name"]["value"] for p in projects] == ["Expense Tracker", "Plant Disease Detection"]
    assert [t["value"] for t in projects[0]["technologies"]] == ["Flask", "SQLite"]
    assert len(projects[0]["contributions"]) == 2
    assert [c["value"] for c in projects[1]["contributions"]] == ["Trained a CNN on leaf images to classify diseases."]


def test_title_after_plain_sentence_description_starts_a_new_project():
    text = (
        "Library Management System\n"
        "A desktop application for issuing and returning books.\n"
        "Online Quiz Portal\n"
        "A web portal where students attempt timed quizzes.\n"
    )
    projects = ProjectParser.parse_projects_section(text)
    assert [p.name.value for p in projects] == ["Library Management System", "Online Quiz Portal"]
    assert projects[1].description.value == "A web portal where students attempt timed quizzes."


def test_wrapped_bullet_and_sentence_lines_do_not_start_projects():
    text = (
        "Chat Application | Socket.IO, Node.js\n"
        "• Built real-time messaging between students using\n"
        "WebSockets and a Node.js server\n"
        "• Deployed the app.\n"
        "Deployed on Render\n"
        "Tech Stack: Socket.IO, Node.js, Express\n"
    )
    projects = ProjectParser.parse_projects_section(text)
    assert len(projects) == 1
    assert [t.value for t in projects[0].technologies] == ["Socket.IO", "Node.js", "Express"]


def test_single_project_layout_is_unchanged():
    text = "Campus Marketplace\nFull stack marketplace using React, Node.js and PostgreSQL, deployed with Docker on AWS.\n"
    projects = ProjectParser.parse_projects_section(text)
    assert len(projects) == 1
    assert projects[0].description.value.startswith("Full stack marketplace")
    assert {t.value for t in projects[0].technologies} == {"React", "Node.js", "PostgreSQL", "Docker", "AWS"}


# --- c. phone numbers and education details ---------------------------------------------------------


@pytest.mark.parametrize("written", ["+91 98765 43210", "+91-9876543210", "09876543210", "9876543210", "(+91) 98765-43210"])
def test_indian_phone_numbers_are_extracted(written):
    data = _parse(f"Sneha Kulkarni\nsneha@example.com | {written}\n\nSkills\nPython\n")
    assert data["personalInfo"]["phone"]["value"] == written


def test_education_entry_has_branch_years_and_grade():
    data = _parse(ROHAN)
    degree, school = data["education"]
    assert _value(degree["degree"]) == "B.Tech"
    assert _value(degree["branch"]) == "Computer Science and Engineering"
    assert _value(degree["institution"]) == "Example Institute of Technology"
    assert (_value(degree["startYear"]), _value(degree["endYear"])) == ("2021", "2025")
    assert degree["grade"] == {"value": 8.62, "scale": 10.0, "kind": "CGPA", "text": "CGPA: 8.62/10", "scaleInferred": False}
    assert _value(degree["gpa"]) == "8.62/10", "the existing gpa field is still filled"

    assert _value(school["degree"]) == "Class XII"
    assert school["branch"] is None, "a school board is not a branch"
    assert (school["grade"]["value"], school["grade"]["scale"], school["grade"]["kind"]) == (87.0, 100.0, "Percentage")


def test_ongoing_and_expected_years():
    ananya = _parse(ANANYA)["education"][0]
    assert _value(ananya["degree"]) == "Bachelor of Engineering"
    assert _value(ananya["branch"]) == "Electronics and Communication Engineering"
    assert _value(ananya["startYear"]) == "2022"
    assert ananya["endYear"] is None, "'Present' is not turned into a year"
    assert ananya["isCurrent"] is True
    assert (ananya["grade"]["value"], ananya["grade"]["scale"], ananya["grade"]["scaleInferred"]) == (8.62, 10.0, True)

    kabir = _parse(KABIR)["education"][0]
    assert _value(kabir["branch"]) == "Information Technology"
    assert _value(kabir["endYear"]) == "2025" and kabir["startYear"] is None
    assert kabir["isCurrent"] is True
    assert (kabir["grade"]["value"], kabir["grade"]["kind"]) == (8.1, "CGPA")


@pytest.mark.parametrize("written, expected", [
    ("CGPA: 8.62/10", (8.62, 10.0, "CGPA", False)),
    ("CGPA 8.62", (8.62, 10.0, "CGPA", True)),
    ("8.62 CGPA", (8.62, 10.0, "CGPA", True)),
    ("GPA 3.6/4", (3.6, 4.0, "GPA", False)),
    ("GPA: 3.6", (3.6, None, "GPA", False)),
    ("Percentage: 87%", (87.0, 100.0, "Percentage", False)),
    ("Aggregate 76.4%", (76.4, 100.0, "Percentage", False)),
    ("CPI 9.1 / 10", (9.1, 10.0, "CPI", False)),
])
def test_grade_formats(written, expected):
    grade = EducationParser.extract_grade(f"B.Tech, Example College, 2024, {written}")
    assert (grade.value, grade.scale, grade.kind, grade.scaleInferred) == expected


@pytest.mark.parametrize("written", ["CGPA 11.2/10", "GPA 4.5/4", "Percentage: 120%", "2021 - 2025"])
def test_impossible_or_missing_grades_are_rejected(written):
    assert EducationParser.extract_grade(written) is None


@pytest.mark.parametrize("line, branch", [
    ("B.E. Mechanical Engineering, Example Engineering College, 2024", "Mechanical Engineering"),
    ("B.Tech (ECE), Example Institute of Technology, 2025", "ECE"),
    ("Bachelor of Technology in Information Technology from Example University, 2023", "Information Technology"),
    ("B.Tech, Example Institute of Information Technology, 2025", None),
])
def test_branch_is_read_as_written(line, branch):
    entry = EducationParser.parse_education_section(line)[0]
    assert (entry.branch.value if entry.branch else None) == branch


def test_existing_education_fields_are_kept_in_the_response():
    entry = _parse(ROHAN)["education"][0]
    for key in ("institution", "degree", "endYear", "gpa", "branch", "startYear", "grade", "isCurrent"):
        assert key in entry


# --- d. achievements --------------------------------------------------------------------------------


def test_achievements_section_is_returned_as_a_list():
    achievements = [a["value"] for a in _parse(ROHAN)["achievements"]]
    assert achievements == ["Winner, Smart India Hackathon 2024 (software edition)", "Solved 400+ problems on LeetCode"]


@pytest.mark.parametrize("heading", ["Achievements", "Awards", "Honours", "Honors", "Accomplishments", "Awards & Achievements"])
def test_achievement_headings(heading):
    text = f"Arjun Rao\narjun@example.com\n\n{heading}\n- First place, college coding contest 2023\n- Department topper\n"
    data = _parse(text)
    assert [a["value"] for a in data["achievements"]] == ["First place, college coding contest 2023", "Department topper"]


def test_unbulleted_awards_are_one_item_per_line():
    achievements = [a["value"] for a in _parse(ANANYA)["achievements"]]
    assert achievements == [
        "Best Paper Award, National Student Conference on Signal Processing 2024",
        "Merit scholarship for academic excellence",
    ]


# --- e. nothing invented ----------------------------------------------------------------------------


def test_no_degree_is_invented():
    data = _parse(KABIR)
    assert data["education"][0]["degree"] is None
    entry = EducationParser.parse_education_section("Computer Science, Example University, 2024")[0]
    assert entry.degree is None, "no default such as B.Tech or B.S. is filled in"
    assert entry.branch.value == "Computer Science"


def test_no_spoken_language_is_invented():
    data = _parse(KABIR)
    assert _spoken(data) == [], "no languages section means no spoken languages"
    assert {"Java", "Kotlin", "SQL"} <= set(_skill_names(data))


def test_languages_section_without_known_language_returns_nothing():
    data = _parse("Isha Menon\nisha@example.com\n\nLanguages\nKlingon (fluent)\n")
    assert _spoken(data) == []


# --- through the HTTP endpoint -----------------------------------------------------------------------


def test_extract_endpoint_returns_new_fields_and_honest_extractor(client):
    res = client.post("/api/v1/extract", files={"file": ("resume.txt", io.BytesIO(ROHAN.encode()), "text/plain")})
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert data["education"][0]["grade"]["scale"] == 10.0
    assert data["achievements"][0]["value"].startswith("Winner")
    assert data["personalInfo"]["phone"]["extractor"] == "rule-based:header-parser-v1"
    assert data["projects"][0]["name"]["extraction_method"] == "title-heuristic"
    assert "transformer_model" not in res.text
