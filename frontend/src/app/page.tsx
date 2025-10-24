export default function HomePage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gradient mb-4">
          AI Training Platform
        </h1>
        <p className="text-lg text-muted-foreground mb-8">
          Comprehensive AI-powered training and learning platform
        </p>
        <div className="space-x-4">
          <a
            href="/auth/signin"
            className="btn btn-primary px-6 py-2"
          >
            Sign In
          </a>
          <a
            href="/auth/signup"
            className="btn btn-outline px-6 py-2"
          >
            Sign Up
          </a>
        </div>
      </div>
    </div>
  );
}