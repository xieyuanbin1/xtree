package model

type Canvas struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type CanvasInput struct {
	Name string `json:"name"`
}

type Person struct {
	ID             string  `json:"id"`
	CanvasID       string  `json:"canvasId"`
	Name           string  `json:"name"`
	AvatarURL      *string `json:"avatarUrl"`
	Gender         string  `json:"gender"`
	BirthDate      *string `json:"birthDate"`
	BirthCalendar  string  `json:"birthCalendar"`
	BirthLeapMonth bool    `json:"birthLeapMonth"`
	DeathDate      *string `json:"deathDate"`
	IsDeceased     bool    `json:"isDeceased"`
	Address        *string `json:"address"`
	Occupation     *string `json:"occupation"`
	X              float64 `json:"x"`
	Y              float64 `json:"y"`
	CreatedAt      string  `json:"createdAt"`
	UpdatedAt      string  `json:"updatedAt"`
}

type Relationship struct {
	ID           string  `json:"id"`
	CanvasID     string  `json:"canvasId"`
	Type         string  `json:"type"`
	FromPersonID string  `json:"fromPersonId"`
	ToPersonID   string  `json:"toPersonId"`
	IsDivorced   bool    `json:"isDivorced"`
	MarriageDate *string `json:"marriageDate"`
	DivorceDate  *string `json:"divorceDate"`
	ParentType   *string `json:"parentType"`
	ParentRole   *string `json:"parentRole"`
	CreatedAt    string  `json:"createdAt"`
	UpdatedAt    string  `json:"updatedAt"`
}

type PersonInput struct {
	Name           string  `json:"name"`
	AvatarURL      string  `json:"avatarUrl"`
	Gender         string  `json:"gender"`
	BirthDate      string  `json:"birthDate"`
	BirthCalendar  string  `json:"birthCalendar"`
	BirthLeapMonth bool    `json:"birthLeapMonth"`
	DeathDate      string  `json:"deathDate"`
	IsDeceased     bool    `json:"isDeceased"`
	Address        string  `json:"address"`
	Occupation     string  `json:"occupation"`
	X              float64 `json:"x"`
	Y              float64 `json:"y"`
}

type PositionInput struct {
	X *float64 `json:"x"`
	Y *float64 `json:"y"`
}

type RelationshipInput struct {
	Type         string `json:"type"`
	FromPersonID string `json:"fromPersonId"`
	ToPersonID   string `json:"toPersonId"`
	IsDivorced   bool   `json:"isDivorced"`
	MarriageDate string `json:"marriageDate"`
	DivorceDate  string `json:"divorceDate"`
	ParentType   string `json:"parentType"`
	ParentRole   string `json:"parentRole"`
}

type RelationshipUpdateInput struct {
	IsDivorced   bool   `json:"isDivorced"`
	MarriageDate string `json:"marriageDate"`
	DivorceDate  string `json:"divorceDate"`
	ParentType   string `json:"parentType"`
	ParentRole   string `json:"parentRole"`
}

type Graph struct {
	Persons       []Person       `json:"persons"`
	Relationships []Relationship `json:"relationships"`
}
