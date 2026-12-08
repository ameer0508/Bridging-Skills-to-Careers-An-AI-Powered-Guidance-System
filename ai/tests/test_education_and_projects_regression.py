import io
import docx
import pymupdf
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.resume_intelligence.education_parser import EducationParser
from app.resume_intelligence.project_parser import ProjectParser
from app.resume_intelligence.section_classifier import SectionClassifier

client = TestClient(app)
INTERNAL_HEADERS = {"X-Internal-Service-Key": settings.INTERNAL_SERVICE_KEY}


# ---------------------------------------------------------------------------
# Education Grading Regression Tests
# ---------------------------------------------------------------------------


def test_education_percentage_only_not_converted_to_cgpa():
    for text in (
        "B.Sc Computer Science\nExample University\n2020 - 2023\n85%",
        "Class XII (CBSE)\nNational Public School\n2020\n92.5 percent",
        "B.E. Information Science\nVTU\n2019 - 2023\nPercentage: 78",
    ):
        entries = EducationParser.parse_education_section(text)
        assert len(entries) == 1
        edu = entries[0]
        assert edu.gradeType == "percentage"
        assert edu.gradeScale == "100"
        assert edu.gpa is not None
        assert "%" in edu.gpa.value
        assert "CGPA" not in edu.gpa.value.upper()


def test_education_cgpa_out_of_10():
    entries = EducationParser.parse_education_section(
        "B.Tech in Computer Science\nNHCE Bengaluru\n2021 - 2025\nCGPA: 9.2/10"
    )
    assert len(entries) == 1
    edu = entries[0]
    assert edu.gradeType == "cgpa"
    assert edu.gradeScale == "10"
    assert edu.gradeValue is not None and edu.gradeValue.value == "9.2"
    assert edu.gpa is not None and "9.2 CGPA / 10" == edu.gpa.value


def test_education_gpa_out_of_4():
    entries = EducationParser.parse_education_section(
        "Master of Science in Data Science\nState University\n2023 - 2025\nGPA: 3.6/4.0"
    )
    assert len(entries) == 1
    edu = entries[0]
    assert edu.gradeType == "gpa"
    assert edu.gradeScale == "4.0"
    assert edu.gradeValue is not None and edu.gradeValue.value == "3.6"
    assert edu.gpa is not None and "3.6 GPA / 4.0" == edu.gpa.value


def test_education_letter_grade_and_classification():
    entries = EducationParser.parse_education_section(
        "Bachelor of Engineering\nAnna University\n2018 - 2022\nGrade: A+\n\n"
        "Diploma in Computer Applications\nCity Academy\n2016 - 2018\nFirst Class with Distinction"
    )
    assert len(entries) == 2
    assert entries[0].gradeType == "letter_grade"
    assert entries[0].gradeValue is not None and entries[0].gradeValue.value == "A+"
    assert entries[0].gpa is not None and entries[0].gpa.value == "Grade: A+"

    assert entries[1].gradeType == "classification"
    assert entries[1].gpa is not None and "First Class with Distinction" in entries[1].gpa.value


def test_education_multiple_entries_with_different_scales_isolated():
    text = (
        "B.Tech in AI & ML\nPES University\n2021 - 2025\n8.5 CGPA\n\n"
        "Class XII\nDelhi Public School\n2021\n94.2%\n\n"
        "Class X\nDelhi Public School\n2019\n"
    )
    entries = EducationParser.parse_education_section(text)
    assert len(entries) == 3

    assert entries[0].gradeType == "cgpa"
    assert entries[0].gradeScale is None  # scale not stated -> never assumed
    assert entries[0].gpa is not None and entries[0].gpa.value == "8.5 CGPA"

    assert entries[1].gradeType == "percentage"
    assert entries[1].gradeScale == "100"
    assert entries[1].gpa is not None and entries[1].gpa.value == "94.2%"

    # Entry 3 has missing grading info -> must NOT inherit entry 1 or 2's grade
    assert entries[2].gpa is None
    assert entries[2].gradeType is None


def test_education_ambiguous_numeric_preserved_as_unknown():
    entries = EducationParser.parse_education_section(
        "B.Sc Physics\nCentral College\n2020 - 2023\nScore: 8.5"
    )
    assert len(entries) == 1
    edu = entries[0]
    assert edu.gradeType == "unknown"
    assert edu.gradeScale is None
    assert edu.gradeValue is not None and edu.gradeValue.value == "8.5"


# ---------------------------------------------------------------------------
# Dynamic Project Section & Multi-Project Extraction Tests
# ---------------------------------------------------------------------------


def test_dynamic_project_headings_recognized():
    for heading in (
        "Projects",
        "Featured Projects",
        "Academic Projects",
        "Personal Projects",
        "Selected Projects",
        "Key Projects",
        "Relevant Projects",
        "Technical Projects",
        "Project Experience",
        "Major Projects",
        "University Projects",
        "Portfolio Projects",
        "Software Projects",
        "1. Featured Projects:",
    ):
        sections = SectionClassifier.classify_sections(
            f"{heading}\nSkillBridge AI\nBuilt an AI career guidance platform using Python and React."
        )
        assert "projects" in sections, f"Heading '{heading}' was not classified as projects"


def test_featured_projects_extracts_all_entries_urls_dates_and_tech():
    resume_text = """Priya Nair
priya@example.com

Featured Projects

1. SkillBridge Career Platform | React, TypeScript, FastAPI | Jan 2025 - May 2025
Built an AI-powered career guidance and resume intelligence platform.
- Implemented deterministic skill extraction and reduced latency by 95%.
GitHub: https://github.com/priyanair/skillbridge

2. Distributed Log Monitor
Description: Real-time log ingestion and anomaly alerting service for microservices.
Technologies: Go, Docker, Kubernetes, PostgreSQL
Duration: Aug 2024 - Dec 2024
- Handled 10k+ events per second with automated health checks.

Pulse Analytics Dashboard
Standalone heading project for visualizing cohort retention metrics using Python and MongoDB.
https://github.com/priyanair/pulse-analytics
"""
    sections = SectionClassifier.classify_sections(resume_text)
    assert "projects" in sections
    projects = ProjectParser.parse_projects_section(sections["projects"])
    assert len(projects) == 3

    p1, p2, p3 = projects
    assert p1.name is not None and "SkillBridge" in p1.name.value
    assert p1.duration is not None and "Jan 2025" in p1.duration.value
    assert p1.projectUrl is not None and "github.com/priyanair/skillbridge" in p1.projectUrl.value
    assert {t.value for t in p1.technologies} >= {"React", "TypeScript", "FastAPI"}
    assert len(p1.outcomes) >= 1

    assert p2.name is not None and "Distributed Log Monitor" in p2.name.value
    assert p2.description is not None and "Real-time log ingestion" in p2.description.value
    assert p2.duration is not None and "Aug 2024" in p2.duration.value
    assert {t.value for t in p2.technologies} >= {"Docker", "Kubernetes", "PostgreSQL"}

    assert p3.name is not None and "Pulse Analytics Dashboard" in p3.name.value
    assert p3.projectUrl is not None and "github.com/priyanair/pulse-analytics" in p3.projectUrl.value
    assert {t.value for t in p3.technologies} >= {"Python", "MongoDB"}


def test_unrelated_sections_with_project_word_not_misclassified():
    text = """Work Experience
Project Manager, Acme Systems (2022 - 2024)
- Led a project migration from monolith to microservices.

Certifications
Project Management Professional (PMP)

Education
B.Tech Computer Science, NHCE (2018 - 2022)
CGPA: 8.9/10
"""
    sections = SectionClassifier.classify_sections(text)
    assert not sections.get("projects")
    assert "experience" in sections
    assert "certifications" in sections
    assert "education" in sections


def test_no_project_section_returns_empty():
    text = """John Doe
john@example.com
Skills
Python, SQL, Docker
Education
B.Sc Computer Science, City University, 2022
82%
"""
    sections = SectionClassifier.classify_sections(text)
    assert ProjectParser.parse_projects_section(sections.get("projects", "")) == []


def test_pdf_and_docx_end_to_end_extract_education_and_featured_projects():
    sample = """Aarav Verma
aarav@example.com

Education
B.Tech Computer Science, NHCE Bengaluru (2021 - 2025)
CGPA: 8.7/10

Class XII, National Public School (2021)
91.5%

Featured Projects
Cloud Cost Optimizer | Python, AWS, Docker | Feb 2024 - Jun 2024
Automated idle EC2 detection and reduced cloud spend by 30%.
https://github.com/aarav/cloud-cost-optimizer

Smart Resume Parser
Built a multi-format PDF and DOCX parser with FastAPI and React.
Tech Stack: Python, FastAPI, React
"""
    # PDF upload test
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((50, 50), sample, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()

    r_pdf = client.post(
        "/api/v1/extract",
        headers=INTERNAL_HEADERS,
        files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
    )
    assert r_pdf.status_code == 200
    pdf_data = r_pdf.json()["data"]
    assert len(pdf_data["education"]) == 2
    assert pdf_data["education"][0]["gradeType"] == "cgpa"
    assert pdf_data["education"][1]["gradeType"] == "percentage"
    assert pdf_data["education"][1]["gpa"]["value"] == "91.5%"
    assert len(pdf_data["projects"]) == 2

    # DOCX upload test
    d = docx.Document()
    for line in sample.splitlines():
        d.add_paragraph(line)
    dbuf = io.BytesIO()
    d.save(dbuf)

    r_docx = client.post(
        "/api/v1/extract",
        headers=INTERNAL_HEADERS,
        files={
            "file": (
                "resume.docx",
                dbuf.getvalue(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert r_docx.status_code == 200
    docx_data = r_docx.json()["data"]
    assert len(docx_data["education"]) == 2
    assert docx_data["education"][1]["gradeType"] == "percentage"
    assert len(docx_data["projects"]) == 2
