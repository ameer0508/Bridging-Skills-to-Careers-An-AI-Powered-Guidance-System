from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional

class ExtractedEntity(BaseModel):
    value: str
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0, description="Estimate reported by an AI model when one produced this value. None when no confidence was measured, which is always the case for the rule-based parser.")
    source: Optional[str] = "resume_body"
    extractor: Optional[str] = Field(default=None, description="Which rule-based extractor produced this value, e.g. 'rule-based:cert-parser-v1'. None when it came from an AI provider or is unknown.")
    extraction_method: Optional[str] = None

class PersonalInfo(BaseModel):
    fullName: Optional[ExtractedEntity] = None
    email: Optional[ExtractedEntity] = None
    phone: Optional[ExtractedEntity] = None
    linkedin: Optional[ExtractedEntity] = None
    github: Optional[ExtractedEntity] = None
    portfolio: Optional[ExtractedEntity] = None

class EducationGrade(BaseModel):
    """A grade as written on the resume, e.g. "CGPA: 8.62/10" -> value 8.62, scale 10."""
    value: float = Field(..., description="The number written, e.g. 8.62 or 87.")
    scale: Optional[float] = Field(default=None, description="What the value is out of: 10, 4, 100 for a percentage. None when neither written nor fixed by the value.")
    kind: str = Field(..., description="CGPA, GPA, CPI, SGPA or Percentage.")
    text: str = Field(..., description="The grade text as written in the resume.")
    scaleInferred: bool = Field(default=False, description="True when the scale was not written but follows from the value (a CGPA above 4 can only be out of 10).")

class Education(BaseModel):
    institution: Optional[ExtractedEntity] = None
    degree: Optional[ExtractedEntity] = None
    branch: Optional[ExtractedEntity] = None
    startYear: Optional[ExtractedEntity] = None
    endYear: Optional[ExtractedEntity] = None
    gpa: Optional[ExtractedEntity] = None
    grade: Optional[EducationGrade] = None
    isCurrent: Optional[bool] = Field(default=None, description="True when the resume says the course is ongoing (Present, Pursuing, Expected <year>). None when not stated.")

class Experience(BaseModel):
    company: Optional[ExtractedEntity] = None
    role: Optional[ExtractedEntity] = None
    duration: Optional[ExtractedEntity] = None
    responsibilities: List[ExtractedEntity] = Field(default_factory=list)

class Project(BaseModel):
    name: Optional[ExtractedEntity] = None
    description: Optional[ExtractedEntity] = None
    technologies: List[ExtractedEntity] = Field(default_factory=list)
    contributions: List[ExtractedEntity] = Field(default_factory=list)

class Skill(BaseModel):
    name: str
    category: str = Field(description="e.g., Programming Languages, Frameworks, Databases, Cloud, DevOps, AI/ML, Cybersecurity, Tools")
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0, description="Estimate reported by an AI model when one produced this value. None when no confidence was measured, which is always the case for the rule-based parser.")

class ParsedResumeResponse(BaseModel):
    personalInfo: PersonalInfo
    education: List[Education] = Field(default_factory=list)
    experience: List[Experience] = Field(default_factory=list)
    projects: List[Project] = Field(default_factory=list)
    skills: List[Skill] = Field(default_factory=list)
    certifications: List[ExtractedEntity] = Field(default_factory=list)
    achievements: List[ExtractedEntity] = Field(default_factory=list)
    languages: List[ExtractedEntity] = Field(default_factory=list)
    interests: List[ExtractedEntity] = Field(default_factory=list)
