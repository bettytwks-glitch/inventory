import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthResponse, CurrentUser, LoginRequest, RegisterRequest } from '../../shared/models/employee.model';

const TIMEOUT_MS = 30 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly url = `${environment.apiUrl}/auth`;
  private readonly TOKEN_KEY = 'jwt_token';
  private readonly USER_KEY = 'current_user';

  private currentUserSubject = new BehaviorSubject<CurrentUser | null>(this.loadUser());
  currentUser$ = this.currentUserSubject.asObservable();

  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private readonly activityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
  private boundReset = () => this.resetTimer();

  constructor(private http: HttpClient, private router: Router) {
    if (this.isLoggedIn) this.startTimer();
  }

  get currentUser(): CurrentUser | null { return this.currentUserSubject.value; }
  get isLoggedIn(): boolean { return !!this.getToken(); }
  get isAdmin(): boolean { return this.currentUser?.role === 'admin'; }
  get mustChangePassword(): boolean { return !!this.currentUser?.mustChangePassword; }

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.url}/login`, request).pipe(
      tap(res => this.storeAuth(res))
    );
  }

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.url}/register`, request).pipe(
      tap(res => this.storeAuth(res))
    );
  }

  changePassword(oldPassword: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/change-password`, { oldPassword, newPassword }).pipe(
      tap(() => this.patchCurrentUser({ mustChangePassword: false }))
    );
  }

  forgotPassword(employeeId: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/forgot-password`, { employeeId });
  }

  resetPassword(token: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/reset-password`, { token, newPassword });
  }

  logout(): void {
    this.stopTimer();
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.currentUserSubject.next(null);
    this.router.navigate(['/auth/login']);
  }

  private startTimer(): void {
    this.activityEvents.forEach(e => window.addEventListener(e, this.boundReset, { passive: true }));
    this.resetTimer();
  }

  private resetTimer(): void {
    if (this.timeoutId) clearTimeout(this.timeoutId);
    this.timeoutId = setTimeout(() => this.logout(), TIMEOUT_MS);
  }

  private stopTimer(): void {
    if (this.timeoutId) { clearTimeout(this.timeoutId); this.timeoutId = null; }
    this.activityEvents.forEach(e => window.removeEventListener(e, this.boundReset));
  }

  getToken(): string | null { return localStorage.getItem(this.TOKEN_KEY); }

  patchCurrentUser(patch: Partial<CurrentUser>): void {
    const user = this.currentUser;
    if (!user) return;
    const updated = { ...user, ...patch };
    localStorage.setItem(this.USER_KEY, JSON.stringify(updated));
    this.currentUserSubject.next(updated);
  }

  private storeAuth(res: AuthResponse): void {
    const user: CurrentUser = {
      employeeId: res.employeeId,
      name: res.name,
      department: res.department,
      site: res.site,
      role: res.role ?? 'user',
      mustChangePassword: res.mustChangePassword ?? false
    };
    localStorage.setItem(this.TOKEN_KEY, res.token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    this.currentUserSubject.next(user);
    this.startTimer();
  }

  private loadUser(): CurrentUser | null {
    const raw = localStorage.getItem(this.USER_KEY);
    return raw ? JSON.parse(raw) : null;
  }
}