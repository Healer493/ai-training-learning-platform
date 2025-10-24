import Layout from '@/components/layout/Layout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { BookOpen, TrendingUp, Award, Clock } from 'lucide-react';

export default function DashboardPage() {
  // Mock data - replace with actual API calls
  const stats = [
    {
      title: 'Courses Enrolled',
      value: '12',
      description: '3 courses in progress',
      icon: BookOpen,
      color: 'text-blue-600',
    },
    {
      title: 'Progress',
      value: '68%',
      description: 'Average completion rate',
      icon: TrendingUp,
      color: 'text-green-600',
    },
    {
      title: 'Certificates',
      value: '5',
      description: 'Certificates earned',
      icon: Award,
      color: 'text-purple-600',
    },
    {
      title: 'Learning Time',
      value: '124h',
      description: 'Total learning hours',
      icon: Clock,
      color: 'text-orange-600',
    },
  ];

  const recentCourses = [
    {
      id: '1',
      title: 'Introduction to AI',
      description: 'Learn the fundamentals of artificial intelligence',
      progress: 75,
      thumbnail: '/api/placeholder/300/200',
    },
    {
      id: '2',
      title: 'Machine Learning Basics',
      description: 'Understanding ML algorithms and applications',
      progress: 45,
      thumbnail: '/api/placeholder/300/200',
    },
    {
      id: '3',
      title: 'Data Science Fundamentals',
      description: 'Essential concepts for data analysis',
      progress: 90,
      thumbnail: '/api/placeholder/300/200',
    },
  ];

  return (
    <Layout showSidebar>
      <div className="space-y-6">
        {/* Page Header */}
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back! Here's your learning progress overview.
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <Card key={index}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    {stat.title}
                  </CardTitle>
                  <Icon className={`h-4 w-4 ${stat.color}`} />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stat.value}</div>
                  <p className="text-xs text-muted-foreground">
                    {stat.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Recent Courses */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Card className="md:col-span-2 lg:col-span-3">
            <CardHeader>
              <CardTitle>Recent Courses</CardTitle>
              <CardDescription>
                Continue your learning journey
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {recentCourses.map((course) => (
                  <Card key={course.id} className="hover:shadow-md transition-shadow">
                    <div className="aspect-video bg-muted rounded-t-lg mb-4"></div>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg">{course.title}</CardTitle>
                      <CardDescription>{course.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>Progress</span>
                          <span>{course.progress}%</span>
                        </div>
                        <div className="w-full bg-secondary rounded-full h-2">
                          <div
                            className="bg-primary h-2 rounded-full transition-all duration-300"
                            style={{ width: `${course.progress}%` }}
                          ></div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}