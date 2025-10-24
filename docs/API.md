# API Documentation

## Base URL

- Development: `http://localhost:5000/api`
- Production: `https://your-domain.com/api`

## Authentication

The API uses JWT (JSON Web Tokens) for authentication. Include the token in the `Authorization` header:

```
Authorization: Bearer <your-jwt-token>
```

## Response Format

All API responses follow this format:

```json
{
  "success": true,
  "data": {},
  "message": "Operation successful",
  "error": "Error message (if any)"
}
```

## Error Handling

- **400**: Bad Request - Validation errors or invalid input
- **401**: Unauthorized - Authentication required or invalid token
- **403**: Forbidden - Insufficient permissions
- **404**: Not Found - Resource not found
- **409**: Conflict - Resource already exists
- **429**: Too Many Requests - Rate limit exceeded
- **500**: Internal Server Error - Server error

## Endpoints

### Authentication

#### Sign In
- **POST** `/auth/signin`
- **Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "password123"
  }
  ```
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "user-id",
        "email": "user@example.com",
        "name": "User Name",
        "role": "STUDENT"
      },
      "token": "jwt-token",
      "refreshToken": "refresh-token"
    }
  }
  ```

#### Sign Up
- **POST** `/auth/signup`
- **Body**:
  ```json
  {
    "name": "User Name",
    "email": "user@example.com",
    "password": "password123",
    "confirmPassword": "password123",
    "role": "STUDENT"
  }
  ```

#### Refresh Token
- **POST** `/auth/refresh`
- **Body**:
  ```json
  {
    "refreshToken": "refresh-token"
  }
  ```

#### Sign Out
- **POST** `/auth/signout`
- **Headers**: `Authorization: Bearer <token>`

#### Get Current User
- **GET** `/auth/me`
- **Headers**: `Authorization: Bearer <token>`

#### Change Password
- **POST** `/auth/change-password`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
  ```json
  {
    "currentPassword": "old-password",
    "newPassword": "new-password",
    "confirmNewPassword": "new-password"
  }
  ```

#### Forgot Password
- **POST** `/auth/forgot-password`
- **Body**:
  ```json
  {
    "email": "user@example.com"
  }
  ```

#### Reset Password
- **POST** `/auth/reset-password`
- **Body**:
  ```json
  {
    "token": "reset-token",
    "password": "new-password",
    "confirmPassword": "new-password"
  }
  ```

### Users

#### Get Profile
- **GET** `/users/profile`
- **Headers**: `Authorization: Bearer <token>`

#### Update Profile
- **PUT** `/users/profile`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
  ```json
  {
    "name": "Updated Name",
    "avatar": "avatar-url",
    "preferences": {}
  }
  ```

### Courses

#### Get Courses
- **GET** `/courses`
- **Query Parameters**:
  - `page`: Page number (default: 1)
  - `limit`: Items per page (default: 10)
  - `search`: Search term
  - `category`: Course category
  - `level`: Course level
  - `sortBy`: Sort field
  - `sortOrder`: Sort order (asc/desc)

#### Get Course
- **GET** `/courses/:id`
- **Headers**: `Authorization: Bearer <token>`

#### Create Course
- **POST** `/courses`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
  ```json
  {
    "title": "Course Title",
    "description": "Course Description",
    "content": "Course Content",
    "category": "PROGRAMMING",
    "level": "BEGINNER",
    "duration": 60,
    "price": 99.99,
    "tags": ["tag1", "tag2"]
  }
  ```

#### Update Course
- **PUT** `/courses/:id`
- **Headers**: `Authorization: Bearer <token>`

#### Delete Course
- **DELETE** `/courses/:id`
- **Headers**: `Authorization: Bearer <token>`

#### Enroll in Course
- **POST** `/courses/:id/enroll`
- **Headers**: `Authorization: Bearer <token>`

#### Get Course Progress
- **GET** `/courses/:id/progress`
- **Headers**: `Authorization: Bearer <token>`

### Lessons

#### Get Lessons
- **GET** `/lessons`
- **Query Parameters**:
  - `courseId`: Course ID
  - `page`: Page number
  - `limit`: Items per page

#### Get Lesson
- **GET** `/lessons/:id`
- **Headers**: `Authorization: Bearer <token>`

#### Create Lesson
- **POST** `/lessons`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
  ```json
  {
    "title": "Lesson Title",
    "content": "Lesson Content",
    "courseId": "course-id",
    "order": 1,
    "duration": 30,
    "videoUrl": "video-url"
  }
  ```

#### Complete Lesson
- **POST** `/lessons/:id/complete`
- **Headers**: `Authorization: Bearer <token>`

### Quizzes

#### Get Quizzes
- **GET** `/quizzes`
- **Query Parameters**:
  - `courseId`: Course ID

#### Get Quiz
- **GET** `/quizzes/:id`
- **Headers**: `Authorization: Bearer <token>`

#### Submit Quiz
- **POST** `/quizzes/:id/submit`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
  ```json
  {
    "answers": [
      {
        "questionId": "question-id",
        "answer": "selected-answer"
      }
    ]
  }
  ```

### Chat

#### Get Chat Sessions
- **GET** `/chat/sessions`
- **Headers**: `Authorization: Bearer <token>`

#### Create Chat Session
- **POST** `/chat/sessions`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
  ```json
  {
    "title": "Chat Session Title",
    "courseId": "course-id"
  }
  ```

#### Send Message
- **POST** `/chat/send`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
  ```json
  {
    "sessionId": "session-id",
    "content": "Message content",
    "courseId": "course-id"
  }
  ```

### Progress

#### Get Progress Overview
- **GET** `/progress`
- **Headers**: `Authorization: Bearer <token>`

#### Get Course Progress
- **GET** `/progress/courses`
- **Headers**: `Authorization: Bearer <token>`

#### Get Certificates
- **GET** `/progress/certificates`
- **Headers**: `Authorization: Bearer <token>`

### File Upload

#### Upload Image
- **POST** `/upload/image`
- **Headers**: `Authorization: Bearer <token>`
- **Content-Type**: `multipart/form-data`
- **Body**: File

#### Upload Document
- **POST** `/upload/document`
- **Headers**: `Authorization: Bearer <token>`
- **Content-Type**: `multipart/form-data`
- **Body**: File

## Rate Limiting

- **General API**: 100 requests per 15 minutes per IP
- **Authentication**: 5 requests per minute per IP for signin/signup
- **File Upload**: 10 requests per hour per user

## WebSocket

Real-time features are available via WebSocket connection:

- **URL**: `ws://localhost:5000/ws`
- **Headers**: `Authorization: Bearer <token>`

### Events

#### Join Room
```json
{
  "type": "join_room",
  "data": {
    "roomId": "room-id"
  }
}
```

#### Send Message
```json
{
  "type": "message",
  "data": {
    "content": "message content",
    "roomId": "room-id"
  }
}
```

#### Receive Message
```json
{
  "type": "message",
  "data": {
    "id": "message-id",
    "content": "message content",
    "sender": "sender-info",
    "timestamp": "2023-01-01T00:00:00Z"
  }
}
```

## Data Models

### User
```json
{
  "id": "string",
  "email": "string",
  "name": "string",
  "role": "ADMIN|INSTRUCTOR|STUDENT",
  "avatar": "string",
  "createdAt": "datetime",
  "updatedAt": "datetime"
}
```

### Course
```json
{
  "id": "string",
  "title": "string",
  "description": "string",
  "content": "string",
  "category": "PROGRAMMING|DESIGN|BUSINESS|MARKETING|DATA_SCIENCE|AI_ML|LANGUAGE|OTHER",
  "level": "BEGINNER|INTERMEDIATE|ADVANCED",
  "duration": "number",
  "price": "number",
  "thumbnail": "string",
  "tags": ["string"],
  "isPublished": "boolean",
  "instructor": "User",
  "createdAt": "datetime",
  "updatedAt": "datetime"
}
```

### Lesson
```json
{
  "id": "string",
  "title": "string",
  "content": "string",
  "order": "number",
  "duration": "number",
  "videoUrl": "string",
  "course": "Course",
  "resources": ["LessonResource"],
  "createdAt": "datetime",
  "updatedAt": "datetime"
}
```

## SDK Examples

### JavaScript/TypeScript

```typescript
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add authentication interceptor
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Sign in
const signIn = async (email: string, password: string) => {
  const response = await api.post('/auth/signin', { email, password });
  return response.data;
};

// Get courses
const getCourses = async (params?: any) => {
  const response = await api.get('/courses', { params });
  return response.data;
};
```

### Python

```python
import requests

class AITrainingAPI:
    def __init__(self, base_url='http://localhost:5000/api'):
        self.base_url = base_url
        self.token = None

    def set_token(self, token):
        self.token = token

    def get_headers(self):
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'
        return headers

    def sign_in(self, email, password):
        response = requests.post(
            f'{self.base_url}/auth/signin',
            json={'email': email, 'password': password},
            headers=self.get_headers()
        )
        data = response.json()
        if data['success']:
            self.set_token(data['data']['token'])
        return data

    def get_courses(self, params=None):
        response = requests.get(
            f'{self.base_url}/courses',
            params=params,
            headers=self.get_headers()
        )
        return response.json()
```