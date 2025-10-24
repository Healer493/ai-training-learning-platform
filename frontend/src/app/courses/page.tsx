import { CourseManagement } from '@/components/course/CourseManagement';

export default function CoursesPage() {
  return (
    <CourseManagement
      mode="instructor"
      initialView="list"
    />
  );
}

// 学生视角的课程页面
export default function StudentCoursesPage() {
  return (
    <CourseManagement
      mode="student"
      initialView="list"
    />
  );
}

// 管理员视角的课程管理页面
export default function AdminCoursesPage() {
  return (
    <CourseManagement
      mode="admin"
      initialView="list"
    />
  );
}