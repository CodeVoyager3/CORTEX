/**
 * Small stand-ins for the C and C++ standard libraries and the common test frameworks.
 *
 * A server rarely has these headers, a repository never contains them, and the real ones take most
 * of the time to read. Following `items[0]->save()` only needs the types: that a vector of
 * unique_ptr<Item> gives an Item. Nothing here is ever compiled or run.
 */

const C_LIBRARY = String.raw`
#pragma once
#include <stddef.h>
#include <stdarg.h>
typedef signed char int8_t; typedef short int16_t; typedef int int32_t; typedef long int64_t;
typedef unsigned char uint8_t; typedef unsigned short uint16_t; typedef unsigned int uint32_t; typedef unsigned long uint64_t;
typedef long intptr_t; typedef unsigned long uintptr_t; typedef long intmax_t; typedef unsigned long uintmax_t;
typedef int8_t int_least8_t; typedef uint8_t uint_least8_t; typedef uint16_t uint_least16_t; typedef uint32_t uint_least32_t;
typedef int int_fast32_t; typedef unsigned int uint_fast32_t;
typedef long ssize_t; typedef long off_t; typedef int pid_t; typedef unsigned int uid_t; typedef unsigned int gid_t;
typedef unsigned int mode_t; typedef long time_t; typedef long clock_t; typedef long suseconds_t; typedef unsigned int socklen_t;
typedef struct _FILE FILE; typedef int sig_atomic_t; typedef int wint_t; typedef struct __DIR DIR; typedef long fpos_t;
struct tm { int tm_sec, tm_min, tm_hour, tm_mday, tm_mon, tm_year, tm_wday, tm_yday, tm_isdst; };
struct timeval { time_t tv_sec; suseconds_t tv_usec; };
struct timespec { time_t tv_sec; long tv_nsec; };
struct stat { mode_t st_mode; off_t st_size; time_t st_mtime; unsigned long st_ino, st_dev; };
struct dirent { char d_name[256]; };
struct sockaddr { unsigned short sa_family; char sa_data[14]; };
typedef unsigned long pthread_t; typedef struct { int x; } pthread_mutex_t; typedef struct { int x; } pthread_cond_t;
typedef struct { int x; } pthread_attr_t; typedef struct { int x; } pthread_mutexattr_t; typedef int pthread_once_t; typedef unsigned pthread_key_t;
#ifdef __cplusplus
extern "C" {
#else
#define bool _Bool
#define true 1
#define false 0
#endif
extern FILE *stdin, *stdout, *stderr; extern char **environ;
int *__errno(void);
void *malloc(size_t); void *calloc(size_t, size_t); void *realloc(void *, size_t); void free(void *);
void *memcpy(void *, const void *, size_t); void *memmove(void *, const void *, size_t); void *memset(void *, int, size_t);
int memcmp(const void *, const void *, size_t); size_t strlen(const char *); int strcmp(const char *, const char *);
int strncmp(const char *, const char *, size_t); char *strcpy(char *, const char *); char *strncpy(char *, const char *, size_t);
char *strcat(char *, const char *); char *strdup(const char *); char *strerror(int); char *getenv(const char *);
int printf(const char *, ...); int fprintf(FILE *, const char *, ...); int sprintf(char *, const char *, ...);
int snprintf(char *, size_t, const char *, ...); int vsnprintf(char *, size_t, const char *, va_list); int sscanf(const char *, const char *, ...);
FILE *fopen(const char *, const char *); int fclose(FILE *); size_t fread(void *, size_t, size_t, FILE *);
size_t fwrite(const void *, size_t, size_t, FILE *); int fflush(FILE *); int fseek(FILE *, long, int); long ftell(FILE *);
char *fgets(char *, int, FILE *); int fputs(const char *, FILE *); int puts(const char *); int putchar(int); int fputc(int, FILE *);
int atoi(const char *); double atof(const char *); long strtol(const char *, char **, int); double strtod(const char *, char **);
unsigned long strtoul(const char *, char **, int); long long strtoll(const char *, char **, int); unsigned long long strtoull(const char *, char **, int);
void exit(int); void abort(void); int atexit(void (*)(void)); int rand(void); void srand(unsigned);
time_t time(time_t *); struct tm *localtime(const time_t *); struct tm *gmtime(const time_t *); clock_t clock(void);
int isalpha(int); int isdigit(int); int isalnum(int); int isspace(int); int toupper(int); int tolower(int); int isprint(int); int isxdigit(int);
double sqrt(double); double pow(double, double); double floor(double); double ceil(double); double fabs(double); double log(double); double exp(double);
double sin(double); double cos(double); double tan(double); double atan2(double, double); double fmod(double, double); int abs(int);
int open(const char *, int, ...); int close(int); ssize_t read(int, void *, size_t); ssize_t write(int, const void *, size_t); int unlink(const char *);
unsigned sleep(unsigned); int usleep(unsigned); pid_t getpid(void); pid_t fork(void);
#ifdef __cplusplus
}
#endif
#define errno (*__errno())
#ifndef assert
#define assert(...) ((void)(__VA_ARGS__))
#endif
#ifndef __cplusplus
#define static_assert _Static_assert
#endif
#define EOF (-1)
#define SEEK_SET 0
#define SEEK_CUR 1
#define SEEK_END 2
#define EXIT_SUCCESS 0
#define EXIT_FAILURE 1
#define INT8_MAX 127
#define INT16_MAX 32767
#define INT32_MAX 2147483647
#define INT32_MIN (-INT32_MAX - 1)
#define INT64_MAX 9223372036854775807L
#define INT64_MIN (-INT64_MAX - 1)
#define UINT8_MAX 255
#define UINT16_MAX 65535
#define UINT32_MAX 4294967295U
#define UINT64_MAX 18446744073709551615UL
#define SIZE_MAX UINT64_MAX
#define PRIu64 "lu"
#define PRId64 "ld"
#define PRIx64 "lx"
#define ENOENT 2
#define EINTR 4
#define EINVAL 22
#define HUGE_VAL __builtin_huge_val()
#define INFINITY __builtin_inff()
#define NAN __builtin_nanf("")
#define M_PI 3.14159265358979323846
#define INT_MAX 2147483647
#define INT_MIN (-INT_MAX - 1)
#define UINT_MAX 4294967295U
#define LONG_MAX 9223372036854775807L
#define CHAR_BIT 8
`;

const SEQUENCE = (name: string, extra = '') => `
template <class T, class A = allocator<T>> struct ${name} {
  using value_type = T; using size_type = size_t; using difference_type = ptrdiff_t; using reference = T&; using const_reference = const T&;
  using pointer = T*; using iterator = T*; using const_iterator = const T*; using reverse_iterator = T*; using const_reverse_iterator = const T*;
  ${name}(); explicit ${name}(size_t); ${name}(size_t, const T&); ${name}(initializer_list<T>); template <class I> ${name}(I, I); ~${name}();
  iterator begin(); iterator end(); const_iterator begin() const; const_iterator end() const; const_iterator cbegin() const; const_iterator cend() const;
  reverse_iterator rbegin(); reverse_iterator rend(); const_reverse_iterator rbegin() const; const_reverse_iterator rend() const;
  T& front(); const T& front() const; T& back(); const T& back() const; bool empty() const; size_t size() const; size_t max_size() const;
  void clear(); void push_back(const T&); void push_back(T&&); void pop_back(); void resize(size_t); void resize(size_t, const T&); void swap(${name}&);
  template <class... U> T& emplace_back(U&&...); template <class... U> iterator emplace(const_iterator, U&&...);
  template <class... U> iterator insert(const_iterator, U&&...); iterator insert(const_iterator, initializer_list<T>);
  iterator erase(const_iterator); iterator erase(const_iterator, const_iterator); void assign(size_t, const T&); template <class I> void assign(I, I);
  bool operator==(const ${name}&) const; bool operator<(const ${name}&) const; ${extra}
};`;
const RANDOM = 'T& operator[](size_t); const T& operator[](size_t) const; T& at(size_t); const T& at(size_t) const;';
const FRONT = 'void push_front(const T&); void push_front(T&&); void pop_front(); template <class... U> T& emplace_front(U&&...);';

const ASSOCIATIVE = (name: string, map: boolean, hashed: boolean) => {
  const params = hashed ? 'class H = hash<K>, class E = equal_to<K>' : 'class C = less<K>';
  return `
template <class K, ${map ? 'class V, ' : ''}${params}, class A = allocator<K>> struct ${name} {
  using key_type = K; ${map ? 'using mapped_type = V; using value_type = pair<const K, V>;' : 'using value_type = K;'} using size_type = size_t;
  using iterator = ${map ? '' : 'const '}value_type*; using const_iterator = const value_type*; using reverse_iterator = iterator; using const_reverse_iterator = const_iterator;
  ${name}(); ${name}(initializer_list<value_type>); template <class I> ${name}(I, I); template <class X> explicit ${name}(const X&);
  iterator begin(); iterator end(); const_iterator begin() const; const_iterator end() const; const_iterator cbegin() const; const_iterator cend() const;
  reverse_iterator rbegin(); reverse_iterator rend(); const_reverse_iterator rbegin() const; const_reverse_iterator rend() const;
  template <class Q> iterator find(const Q&); template <class Q> const_iterator find(const Q&) const; iterator find(const K&); const_iterator find(const K&) const;
  template <class Q> iterator lower_bound(const Q&); template <class Q> const_iterator lower_bound(const Q&) const; template <class Q> iterator upper_bound(const Q&); template <class Q> const_iterator upper_bound(const Q&) const;
  pair<iterator, bool> insert(const value_type&); pair<iterator, bool> insert(value_type&&); template <class I> void insert(I, I); template <class... U> pair<iterator, bool> emplace(U&&...);
  size_t count(const K&) const; bool contains(const K&) const; size_t erase(const K&); iterator erase(const_iterator); iterator erase(const_iterator, const_iterator);
  pair<iterator, iterator> equal_range(const K&); bool empty() const; size_t size() const; void clear(); void swap(${name}&); void reserve(size_t);
  ${map ? 'V& operator[](const K&); V& operator[](K&&); V& at(const K&); const V& at(const K&) const; template <class... U> pair<iterator, bool> try_emplace(const K&, U&&...); template <class X> pair<iterator, bool> insert_or_assign(const K&, X&&);' : ''}
  bool operator==(const ${name}&) const;
};`;
};

const TRAITS = 'void null_pointer integral floating_point array enum union class function pointer reference lvalue_reference rvalue_reference member_pointer member_function_pointer arithmetic fundamental object scalar compound const volatile trivial trivially_copyable standard_layout empty polymorphic abstract final signed unsigned default_constructible copy_constructible move_constructible copy_assignable move_assignable destructible nothrow_move_constructible nothrow_default_constructible nothrow_copy_constructible trivially_destructible trivially_default_constructible aggregate';
const RELATIONS = 'convertible base_of constructible assignable nothrow_constructible invocable swappable';
const ERRORS = 'logic_error runtime_error invalid_argument domain_error length_error out_of_range range_error overflow_error underflow_error';
const ALGORITHMS_SAME = 'find find_if find_if_not search lower_bound upper_bound partition stable_partition remove remove_if unique min_element max_element adjacent_find rotate copy copy_if copy_n copy_backward move_backward transform fill_n generate_n merge set_union set_difference set_intersection next prev replace_copy unique_copy reverse_copy partial_sum';
const ALGORITHMS_VOID = 'sort stable_sort partial_sort nth_element reverse fill generate iota shuffle random_shuffle push_heap pop_heap make_heap sort_heap replace replace_if advance swap_ranges iter_swap destroy uninitialized_fill';
const ALGORITHMS_BOOL = 'equal all_of any_of none_of binary_search includes is_sorted lexicographical_compare is_permutation';

const list = (names: string, write: (name: string) => string) => names.split(' ').map(write).join('\n');

const CPP_LIBRARY = `
#pragma once
#include "cortex_c.h"
inline void* operator new(size_t, void* p) noexcept { return p; }
namespace std {
using ::size_t; using ::ptrdiff_t; using nullptr_t = decltype(nullptr); using max_align_t = long double; enum class byte : unsigned char {};
using ::int8_t; using ::int16_t; using ::int32_t; using ::int64_t; using ::uint8_t; using ::uint16_t; using ::uint32_t; using ::uint64_t; using ::intptr_t; using ::uintptr_t; using ::intmax_t; using ::uintmax_t; using ::time_t; using ::tm; using ::FILE; using ::va_list;
using ::memcpy; using ::memmove; using ::memset; using ::memcmp; using ::strlen; using ::strcmp; using ::strncmp; using ::printf; using ::fprintf; using ::snprintf; using ::vsnprintf; using ::sprintf; using ::fopen; using ::fclose; using ::fread; using ::fwrite; using ::fflush; using ::malloc; using ::calloc; using ::realloc; using ::free; using ::exit; using ::abort; using ::atexit; using ::getenv; using ::atoi; using ::atof; using ::strtol; using ::strtod; using ::strtoul; using ::strtoll; using ::strtoull; using ::rand; using ::srand; using ::time; using ::localtime; using ::gmtime; using ::isalpha; using ::isdigit; using ::isalnum; using ::isspace; using ::toupper; using ::tolower; using ::sqrt; using ::pow; using ::floor; using ::ceil; using ::fabs; using ::log; using ::exp; using ::sin; using ::cos; using ::tan; using ::fmod;
template <class T> T abs(T); template <class T> bool isnan(T); template <class T> bool isinf(T); template <class T> bool isfinite(T); template <class T> T round(T); template <class T> bool signbit(T);
struct anything { template <class T> anything(const T&); };
template <class T, T v> struct integral_constant { static constexpr T value = v; using value_type = T; using type = integral_constant; constexpr operator T() const { return v; } constexpr T operator()() const { return v; } };
template <bool B> using bool_constant = integral_constant<bool, B>; using true_type = bool_constant<true>; using false_type = bool_constant<false>;
template <bool B, class T = void> struct enable_if {}; template <class T> struct enable_if<true, T> { using type = T; }; template <bool B, class T = void> using enable_if_t = typename enable_if<B, T>::type;
template <bool B, class T, class F> struct conditional { using type = T; }; template <class T, class F> struct conditional<false, T, F> { using type = F; }; template <bool B, class T, class F> using conditional_t = typename conditional<B, T, F>::type;
template <class T, class U> struct is_same : false_type {}; template <class T> struct is_same<T, T> : true_type {}; template <class T, class U> inline constexpr bool is_same_v = is_same<T, U>::value;
template <class T> struct type_identity { using type = T; };
template <class T> struct remove_reference { using type = T; }; template <class T> struct remove_reference<T&> { using type = T; }; template <class T> struct remove_reference<T&&> { using type = T; };
template <class T> struct remove_const { using type = T; }; template <class T> struct remove_const<const T> { using type = T; };
template <class T> struct remove_volatile { using type = T; }; template <class T> struct remove_volatile<volatile T> { using type = T; };
template <class T> struct remove_cv { using type = typename remove_const<typename remove_volatile<T>::type>::type; }; template <class T> struct remove_cvref { using type = typename remove_cv<typename remove_reference<T>::type>::type; };
template <class T> struct decay { using type = typename remove_cvref<T>::type; }; template <class T> struct remove_pointer { using type = T; }; template <class T> struct remove_pointer<T*> { using type = T; };
template <class T> struct remove_extent { using type = T; }; template <class T> struct remove_extent<T[]> { using type = T; }; template <class T> struct add_pointer { using type = typename remove_reference<T>::type*; };
template <class T> struct add_const { using type = const T; }; template <class T> struct add_lvalue_reference { using type = T&; }; template <> struct add_lvalue_reference<void> { using type = void; }; template <class T> struct add_rvalue_reference { using type = T&&; }; template <> struct add_rvalue_reference<void> { using type = void; };
template <class T> struct make_unsigned { using type = unsigned long; }; template <class T> struct make_signed { using type = long; }; template <class T> struct underlying_type { using type = __underlying_type(T); };
${list('remove_reference remove_const remove_volatile remove_cv remove_cvref decay remove_pointer remove_extent add_pointer add_const add_lvalue_reference add_rvalue_reference make_unsigned make_signed underlying_type type_identity', (n) => `template <class T> using ${n}_t = typename ${n}<T>::type;`)}
${list(TRAITS, (n) => `template <class T> struct is_${n} : bool_constant<${{ class: '__is_class(T)', enum: '__is_enum(T)', integral: '__is_integral(T)', floating_point: '__is_floating_point(T)', arithmetic: '__is_arithmetic(T)', pointer: '__is_pointer(T)', void: '__is_void(T)', const: '__is_const(T)', reference: '__is_reference(T)', array: '__is_array(T)', function: '__is_function(T)', signed: '__is_signed(T)', unsigned: '__is_unsigned(T)', empty: '__is_empty(T)', final: '__is_final(T)', abstract: '__is_abstract(T)' }[n] ?? 'true'}> {}; template <class T> inline constexpr bool is_${n}_v = is_${n}<T>::value;`)}
${list(RELATIONS, (n) => `template <class T, class... U> struct is_${n} : bool_constant<${{ convertible: '__is_convertible(T, U...)', base_of: '__is_base_of(T, U...)', constructible: '__is_constructible(T, U...)' }[n] ?? 'true'}> {}; template <class T, class... U> inline constexpr bool is_${n}_v = is_${n}<T, U...>::value;`)}
template <class...> using void_t = void; template <class... B> struct conjunction : bool_constant<(B::value && ...)> {}; template <class... B> struct disjunction : bool_constant<(B::value || ...)> {}; template <class B> struct negation : bool_constant<!B::value> {};
template <class T> typename add_rvalue_reference<T>::type declval() noexcept;
template <class T> constexpr T&& forward(typename remove_reference<T>::type& t) noexcept { return static_cast<T&&>(t); } template <class T> constexpr typename remove_reference<T>::type&& move(T&& t) noexcept { return static_cast<typename remove_reference<T>::type&&>(t); }
template <class F, class... A> auto invoke(F&& f, A&&... a) -> decltype(f(forward<A>(a)...)); template <class F, class... A> struct invoke_result { using type = decltype(declval<F>()(declval<A>()...)); }; template <class F, class... A> using invoke_result_t = typename invoke_result<F, A...>::type; template <class T> struct result_of; template <class F, class... A> struct result_of<F(A...)> : invoke_result<F, A...> {}; template <class T> using result_of_t = typename result_of<T>::type; template <class T, class... U> struct common_type { using type = T; }; template <class... T> using common_type_t = typename common_type<T...>::type;
template <class T> void swap(T&, T&); template <class T, class U = T> T exchange(T&, U&&); template <class T> const T& as_const(T&); template <class T> T* addressof(T&);
struct in_place_t {}; inline constexpr in_place_t in_place{}; struct piecewise_construct_t {}; inline constexpr piecewise_construct_t piecewise_construct{}; struct nothrow_t {}; extern const nothrow_t nothrow;
template <class E> class initializer_list { const E* b; size_t n; public: using value_type = E; using iterator = const E*; using const_iterator = const E*; constexpr initializer_list() noexcept : b(nullptr), n(0) {} constexpr size_t size() const noexcept { return n; } constexpr const E* begin() const noexcept { return b; } constexpr const E* end() const noexcept { return b + n; } };
template <class T> struct allocator { using value_type = T; T* allocate(size_t); void deallocate(T*, size_t); template <class U> struct rebind { using other = allocator<U>; }; }; template <class A> struct allocator_traits { using value_type = typename A::value_type; using pointer = value_type*; using size_type = size_t; static pointer allocate(A&, size_t); static void deallocate(A&, pointer, size_t); };
template <class T = void> struct less { bool operator()(const T&, const T&) const; }; template <class T = void> struct greater { bool operator()(const T&, const T&) const; }; template <class T = void> struct equal_to { bool operator()(const T&, const T&) const; }; template <class T = void> struct plus { T operator()(const T&, const T&) const; }; template <class T> struct hash { size_t operator()(const T&) const; };
template <class A, class B> struct pair { using first_type = A; using second_type = B; A first; B second; pair(); pair(const A&, const B&); template <class X, class Y> pair(X&&, Y&&); template <class X, class Y> pair(const pair<X, Y>&); template <class... U> pair(piecewise_construct_t, U&&...); bool operator==(const pair&) const; bool operator<(const pair&) const; }; template <class A, class B> pair(A, B) -> pair<A, B>;
template <class A, class B> pair<typename decay<A>::type, typename decay<B>::type> make_pair(A&&, B&&);
template <class... T> struct tuple { tuple(); template <class... U> tuple(U&&...); template <class... U> tuple& operator=(const tuple<U...>&); template <class A, class B> tuple& operator=(const pair<A, B>&); bool operator==(const tuple&) const; bool operator<(const tuple&) const; }; template <class... T> tuple(T...) -> tuple<T...>; template <class... T> tuple<typename decay<T>::type...> make_tuple(T&&...); template <class... T> tuple<T&...> tie(T&...); template <class... T> tuple<T&&...> forward_as_tuple(T&&...); struct ignore_t { template <class T> const ignore_t& operator=(T&&) const; }; extern const ignore_t ignore;
template <class T> struct tuple_size; template <class... T> struct tuple_size<tuple<T...>> : integral_constant<size_t, sizeof...(T)> {}; template <class A, class B> struct tuple_size<pair<A, B>> : integral_constant<size_t, 2> {}; template <size_t I, class T> struct tuple_element; template <size_t I, class H, class... T> struct tuple_element<I, tuple<H, T...>> : tuple_element<I - 1, tuple<T...>> {}; template <class H, class... T> struct tuple_element<0, tuple<H, T...>> { using type = H; }; template <class A, class B> struct tuple_element<0, pair<A, B>> { using type = A; }; template <class A, class B> struct tuple_element<1, pair<A, B>> { using type = B; }; template <size_t I, class T> using tuple_element_t = typename tuple_element<I, T>::type;
template <size_t I, class T> typename tuple_element<I, T>::type& get(T&); template <size_t I, class T> const typename tuple_element<I, T>::type& get(const T&); template <class X, class... T> X& get(tuple<T...>&);
template <size_t... I> struct index_sequence {}; template <class T, T... I> struct integer_sequence {}; template <size_t N, size_t... I> struct make_index_sequence_impl : make_index_sequence_impl<N - 1, N - 1, I...> {}; template <size_t... I> struct make_index_sequence_impl<0, I...> { using type = index_sequence<I...>; }; template <size_t N> using make_index_sequence = typename make_index_sequence_impl<N>::type; template <class... T> using index_sequence_for = make_index_sequence<sizeof...(T)>;
struct input_iterator_tag {}; struct output_iterator_tag {}; struct forward_iterator_tag : input_iterator_tag {}; struct bidirectional_iterator_tag : forward_iterator_tag {}; struct random_access_iterator_tag : bidirectional_iterator_tag {};
template <class I> struct iterator_traits { using value_type = typename I::value_type; using reference = typename I::reference; using pointer = typename I::pointer; using difference_type = ptrdiff_t; using iterator_category = typename I::iterator_category; }; template <class T> struct iterator_traits<T*> { using value_type = typename remove_const<T>::type; using reference = T&; using pointer = T*; using difference_type = ptrdiff_t; using iterator_category = random_access_iterator_tag; };
template <class C, class T, class D = ptrdiff_t, class P = T*, class R = T&> struct iterator { using iterator_category = C; using value_type = T; using difference_type = D; using pointer = P; using reference = R; };
template <class C> auto begin(C& c) -> decltype(c.begin()); template <class C> auto end(C& c) -> decltype(c.end()); template <class T, size_t N> T* begin(T (&)[N]); template <class T, size_t N> T* end(T (&)[N]); template <class C> auto size(const C& c) -> decltype(c.size()); template <class C> auto data(C& c) -> decltype(c.data()); template <class I> ptrdiff_t distance(I, I); template <class C> struct inserter_t { using iterator_category = output_iterator_tag; using value_type = void; template <class T> inserter_t& operator=(T&&); inserter_t& operator*(); inserter_t& operator++(); inserter_t operator++(int); }; template <class C> inserter_t<C> back_inserter(C&); template <class C, class I> inserter_t<C> inserter(C&, I); template <class C> using back_insert_iterator = inserter_t<C>; template <class I> I make_move_iterator(I); template <class I> using reverse_iterator = I; template <class T> struct istream_iterator { template <class S> istream_iterator(S&); istream_iterator(); T& operator*(); }; template <class T> struct istreambuf_iterator { template <class S> istreambuf_iterator(S&); istreambuf_iterator(); }; template <class T> struct ostream_iterator { template <class... S> ostream_iterator(S&&...); };
template <class C> struct char_traits { using char_type = C; using int_type = int; static size_t length(const C*); static int compare(const C*, const C*, size_t); static int_type eof(); };
template <class C, class T = char_traits<C>> struct basic_string_view { using value_type = C; using iterator = const C*; using const_iterator = const C*; using size_type = size_t; using traits_type = T; static constexpr size_t npos = size_t(-1); basic_string_view(); basic_string_view(const C*); basic_string_view(const C*, size_t); const C* data() const; size_t size() const; size_t length() const; bool empty() const; const C* begin() const; const C* end() const; const C& operator[](size_t) const; const C& front() const; const C& back() const; basic_string_view substr(size_t, size_t = npos) const; void remove_prefix(size_t); void remove_suffix(size_t); int compare(basic_string_view) const; size_t find(basic_string_view, size_t = 0) const; size_t find(C, size_t = 0) const; size_t rfind(C, size_t = npos) const; bool starts_with(basic_string_view) const; bool ends_with(basic_string_view) const; };
template <class C, class T = char_traits<C>, class A = allocator<C>> struct basic_string { using value_type = C; using iterator = C*; using const_iterator = const C*; using reverse_iterator = C*; using size_type = size_t; using traits_type = T; using reference = C&; using const_reference = const C&; static constexpr size_t npos = size_t(-1);
  basic_string(); basic_string(const C*); basic_string(const C*, size_t); basic_string(size_t, C); basic_string(const basic_string&, size_t, size_t = npos); basic_string(initializer_list<C>); template <class I> basic_string(I, I); explicit basic_string(basic_string_view<C>); basic_string(const basic_string&); basic_string(basic_string&&); basic_string& operator=(const basic_string&); basic_string& operator=(basic_string&&); basic_string& operator=(const C*); basic_string& operator=(C); operator basic_string_view<C>() const;
  const C* c_str() const; const C* data() const; C* data(); size_t size() const; size_t length() const; size_t capacity() const; bool empty() const; void clear(); void reserve(size_t = 0); void resize(size_t, C = C()); void shrink_to_fit(); iterator begin(); iterator end(); const_iterator begin() const; const_iterator end() const; const_iterator cbegin() const; const_iterator cend() const; reverse_iterator rbegin(); reverse_iterator rend(); C& operator[](size_t); const C& operator[](size_t) const; C& at(size_t); C& front(); C& back(); const C& front() const; const C& back() const;
  basic_string& append(const basic_string&); basic_string& append(const C*); basic_string& append(const C*, size_t); basic_string& append(size_t, C); template <class I> basic_string& append(I, I); basic_string& assign(const basic_string&); basic_string& assign(const C*, size_t); basic_string& assign(const C*); template <class I> basic_string& assign(I, I); void push_back(C); void pop_back(); template <class... U> basic_string& insert(U&&...); basic_string& erase(size_t = 0, size_t = npos); iterator erase(const_iterator); iterator erase(const_iterator, const_iterator); template <class... U> basic_string& replace(U&&...); basic_string substr(size_t = 0, size_t = npos) const; int compare(const basic_string&) const; int compare(const C*) const; template <class... U> int compare(size_t, U&&...) const; void swap(basic_string&);
  template <class U> size_t find(const U&, size_t = 0) const; template <class U> size_t rfind(const U&, size_t = npos) const; template <class U> size_t find_first_of(const U&, size_t = 0) const; template <class U> size_t find_last_of(const U&, size_t = npos) const; template <class U> size_t find_first_not_of(const U&, size_t = 0) const; template <class U> size_t find_last_not_of(const U&, size_t = npos) const; bool starts_with(basic_string_view<C>) const; bool ends_with(basic_string_view<C>) const; basic_string& operator+=(const basic_string&); basic_string& operator+=(const C*); basic_string& operator+=(C); };
${['const basic_string<C>&, const basic_string<C>&', 'const basic_string<C>&, const C*', 'const C*, const basic_string<C>&'].map((p) => `template <class C> basic_string<C> operator+(${p}); ${['==', '!=', '<', '>', '<=', '>='].map((o) => `template <class C> bool operator${o}(${p});`).join(' ')}`).join('\n')}
template <class C> basic_string<C> operator+(const basic_string<C>&, C); template <class C> basic_string<C> operator+(C, const basic_string<C>&); template <class C> bool operator==(basic_string_view<C>, basic_string_view<C>); template <class C> bool operator!=(basic_string_view<C>, basic_string_view<C>);
using string = basic_string<char>; using wstring = basic_string<wchar_t>; using u16string = basic_string<char16_t>; using u32string = basic_string<char32_t>; using string_view = basic_string_view<char>; using wstring_view = basic_string_view<wchar_t>;
template <class T> string to_string(T); template <class T> wstring to_wstring(T); int stoi(const string&, size_t* = nullptr, int = 10); long stol(const string&, size_t* = nullptr, int = 10); long long stoll(const string&, size_t* = nullptr, int = 10); unsigned long stoul(const string&, size_t* = nullptr, int = 10); unsigned long long stoull(const string&, size_t* = nullptr, int = 10); double stod(const string&, size_t* = nullptr); float stof(const string&, size_t* = nullptr);
inline namespace literals { inline namespace string_literals { string operator""s(const char*, size_t); } inline namespace string_view_literals { string_view operator""sv(const char*, size_t); } }
${SEQUENCE('vector', `${RANDOM} T* data(); const T* data() const; void reserve(size_t); size_t capacity() const; void shrink_to_fit();`)}
${SEQUENCE('deque', RANDOM + FRONT)}
${SEQUENCE('list', `${FRONT} void sort(); template <class F> void sort(F); void remove(const T&); template <class F> void remove_if(F); void splice(const_iterator, list&); void splice(const_iterator, list&, const_iterator); void reverse(); void unique();`)}
${SEQUENCE('forward_list', FRONT)}
template <class I> vector(I, I) -> vector<typename iterator_traits<I>::value_type>;
template <class T, size_t N> struct array { using value_type = T; using iterator = T*; using const_iterator = const T*; T elements[N ? N : 1]; T* begin(); T* end(); const T* begin() const; const T* end() const; ${RANDOM} T& front(); T& back(); T* data(); const T* data() const; constexpr size_t size() const { return N; } bool empty() const; void fill(const T&); }; template <class T, class... U> array(T, U...) -> array<T, 1 + sizeof...(U)>;
inline constexpr size_t dynamic_extent = size_t(-1); template <class T, size_t N = dynamic_extent> struct span { using value_type = T; using element_type = T; span(); template <class C> span(C&&); span(T*, size_t); T* begin() const; T* end() const; T& operator[](size_t) const; T* data() const; size_t size() const; bool empty() const; T& front() const; T& back() const; span subspan(size_t, size_t = 0) const; span first(size_t) const; span last(size_t) const; };
${ASSOCIATIVE('map', true, false)}${ASSOCIATIVE('multimap', true, false)}${ASSOCIATIVE('unordered_map', true, true)}${ASSOCIATIVE('unordered_multimap', true, true)}${ASSOCIATIVE('set', false, false)}${ASSOCIATIVE('multiset', false, false)}${ASSOCIATIVE('unordered_set', false, true)}${ASSOCIATIVE('unordered_multiset', false, true)}
${list('stack queue', (n) => `template <class T, class C = deque<T>> struct ${n} { T& top(); const T& top() const; T& front(); T& back(); void push(const T&); void push(T&&); template <class... U> T& emplace(U&&...); void pop(); bool empty() const; size_t size() const; void swap(${n}&); };`)}
template <class T, class C = vector<T>, class L = less<T>> struct priority_queue { priority_queue(); template <class... U> explicit priority_queue(U&&...); const T& top() const; void push(const T&); void push(T&&); template <class... U> void emplace(U&&...); void pop(); bool empty() const; size_t size() const; };
template <size_t N> struct bitset { bitset(); bitset(unsigned long long); bool test(size_t) const; bitset& set(); bitset& set(size_t, bool = true); bitset& reset(); bitset& reset(size_t); bool operator[](size_t) const; size_t count() const; bool any() const; bool none() const; size_t size() const; };
template <class T> struct default_delete { void operator()(T*) const; };
template <class T, class D = default_delete<T>> struct unique_ptr { using element_type = T; using pointer = T*; unique_ptr(); unique_ptr(nullptr_t); explicit unique_ptr(T*); template <class E> unique_ptr(T*, E&&); unique_ptr(unique_ptr&&); template <class U, class E> unique_ptr(unique_ptr<U, E>&&); unique_ptr& operator=(unique_ptr&&); template <class U, class E> unique_ptr& operator=(unique_ptr<U, E>&&); unique_ptr& operator=(nullptr_t); T* get() const; T& operator*() const; T* operator->() const; T* release(); void reset(T* = nullptr); explicit operator bool() const; void swap(unique_ptr&); D& get_deleter(); };
template <class T, class D> struct unique_ptr<T[], D> { using element_type = T; unique_ptr(); unique_ptr(nullptr_t); explicit unique_ptr(T*); T* get() const; T& operator[](size_t) const; T* release(); void reset(T* = nullptr); explicit operator bool() const; };
template <class T> struct weak_ptr; template <class T> struct shared_ptr { using element_type = T; shared_ptr(); shared_ptr(nullptr_t); template <class U> explicit shared_ptr(U*); template <class U, class E> shared_ptr(U*, E); template <class U> shared_ptr(const shared_ptr<U>&); template <class U> shared_ptr(shared_ptr<U>&&); template <class U, class E> shared_ptr(unique_ptr<U, E>&&); template <class U> shared_ptr(const shared_ptr<U>&, T*); template <class U> explicit shared_ptr(const weak_ptr<U>&); shared_ptr(const shared_ptr&); shared_ptr& operator=(const shared_ptr&); template <class U> shared_ptr& operator=(const shared_ptr<U>&); template <class U, class E> shared_ptr& operator=(unique_ptr<U, E>&&); T* get() const; typename add_lvalue_reference<T>::type operator*() const; T* operator->() const; void reset(); template <class U> void reset(U*); long use_count() const; explicit operator bool() const; void swap(shared_ptr&); };
template <class T> struct weak_ptr { weak_ptr(); template <class U> weak_ptr(const shared_ptr<U>&); shared_ptr<T> lock() const; bool expired() const; void reset(); }; template <class T> struct enable_shared_from_this { shared_ptr<T> shared_from_this(); shared_ptr<const T> shared_from_this() const; weak_ptr<T> weak_from_this(); };
${['==', '!='].map((o) => `template <class T, class D> bool operator${o}(const unique_ptr<T, D>&, nullptr_t); template <class T> bool operator${o}(const shared_ptr<T>&, nullptr_t); template <class T, class U> bool operator${o}(const shared_ptr<T>&, const shared_ptr<U>&);`).join(' ')}
template <class T, class... A> unique_ptr<T> make_unique(A&&...); template <class T, class... A> shared_ptr<T> make_shared(A&&...); template <class T, class A, class... U> shared_ptr<T> allocate_shared(const A&, U&&...); ${list('static dynamic const reinterpret', (n) => `template <class T, class U> shared_ptr<T> ${n}_pointer_cast(const shared_ptr<U>&);`)}
template <class T> struct function; template <class R, class... A> struct function<R(A...)> { using result_type = R; function(); function(nullptr_t); template <class F> function(F); template <class F> function& operator=(F&&); function& operator=(nullptr_t); R operator()(A...) const; explicit operator bool() const; }; template <class R, class... A> bool operator==(const function<R(A...)>&, nullptr_t); template <class R, class... A> bool operator!=(const function<R(A...)>&, nullptr_t);
template <class T> struct reference_wrapper { reference_wrapper(T&); operator T&() const; T& get() const; }; template <class T> reference_wrapper<T> ref(T&); template <class T> reference_wrapper<const T> cref(const T&); template <class F, class... A> anything bind(F&&, A&&...); template <class F> F mem_fn(F); namespace placeholders { extern const int _1, _2, _3, _4, _5; }
struct nullopt_t { explicit nullopt_t(int); }; extern const nullopt_t nullopt; template <class T> struct optional { using value_type = T; optional(); optional(nullopt_t); template <class U = T> optional(U&&); template <class... U> explicit optional(in_place_t, U&&...); template <class U> optional& operator=(U&&); T& value(); const T& value() const; template <class U> T value_or(U&&) const; T& operator*(); const T& operator*() const; T* operator->(); const T* operator->() const; bool has_value() const; explicit operator bool() const; void reset(); template <class... U> T& emplace(U&&...); }; template <class T> optional<T> make_optional(T&&); template <class T> bool operator==(const optional<T>&, nullopt_t); template <class T> bool operator!=(const optional<T>&, nullopt_t);
struct monostate {}; template <class... T> struct variant { variant(); template <class U> variant(U&&); template <class U> variant& operator=(U&&); size_t index() const; template <class U, class... A> U& emplace(A&&...); }; template <class X, class... T> X& get(variant<T...>&); template <class X, class... T> const X& get(const variant<T...>&); template <class X, class... T> X* get_if(variant<T...>*); template <class X, class... T> const X* get_if(const variant<T...>*); template <class X, class... T> bool holds_alternative(const variant<T...>&); template <class F, class V> decltype(auto) visit(F&& f, V&& v); struct any { any(); template <class T> any(T&&); bool has_value() const; void reset(); }; template <class T, class A> T any_cast(A&&);
struct exception { exception() noexcept; virtual ~exception(); virtual const char* what() const noexcept; }; struct bad_alloc : exception {}; struct bad_cast : exception {}; struct bad_function_call : exception {}; struct bad_optional_access : exception {};
${list(ERRORS, (n) => `struct ${n} : exception { explicit ${n}(const string&); explicit ${n}(const char*); };`)}
struct error_category { const char* name() const; string message(int) const; }; struct error_code { error_code(); error_code(int, const error_category&); int value() const; string message() const; explicit operator bool() const; const error_category& category() const; void clear(); }; const error_category& system_category(); const error_category& generic_category(); enum class errc { invalid_argument }; struct system_error : runtime_error { system_error(error_code, const string& = ""); system_error(int, const error_category&, const string& = ""); const error_code& code() const; }; struct exception_ptr { explicit operator bool() const; }; exception_ptr current_exception(); [[noreturn]] void rethrow_exception(exception_ptr); template <class E> exception_ptr make_exception_ptr(E); [[noreturn]] void terminate(); bool uncaught_exception(); struct type_info { const char* name() const; bool operator==(const type_info&) const; }; struct type_index { type_index(const type_info&); };
struct ios_base { using fmtflags = int; using iostate = int; using openmode = int; using seekdir = int; static constexpr int in = 1, out = 2, binary = 4, app = 8, trunc = 16, ate = 32, beg = 0, cur = 1, end = 2, hex = 1, dec = 2, oct = 4, fixed = 8, scientific = 16, basefield = 7, floatfield = 24, showbase = 32, uppercase = 64, adjustfield = 3, left = 1, right = 2, boolalpha = 128, badbit = 1, eofbit = 2, failbit = 4, goodbit = 0; int flags() const; int flags(int); int setf(int); int setf(int, int); void unsetf(int); long precision() const; long precision(long); long width() const; long width(long); static bool sync_with_stdio(bool); };
template <class C, class T = char_traits<C>> struct basic_streambuf { virtual ~basic_streambuf(); virtual int overflow(int = -1); virtual int underflow(); virtual long xsputn(const C*, long); virtual int sync(); long sputn(const C*, long); int sputc(C); int sgetc(); int sbumpc(); };
template <class C, class T = char_traits<C>> struct basic_ios : ios_base { bool good() const; bool eof() const; bool fail() const; bool bad() const; void clear(int = 0); void setstate(int); int rdstate() const; explicit operator bool() const; bool operator!() const; basic_streambuf<C>* rdbuf() const; basic_streambuf<C>* rdbuf(basic_streambuf<C>*); C fill() const; C fill(C); void exceptions(int); };
template <class C, class T = char_traits<C>> struct basic_ostream : virtual basic_ios<C> { explicit basic_ostream(basic_streambuf<C>*); basic_ostream(); basic_ostream& operator<<(basic_ostream& (*)(basic_ostream&)); basic_ostream& operator<<(ios_base& (*)(ios_base&)); basic_ostream& put(C); basic_ostream& write(const C*, long); basic_ostream& flush(); long tellp(); basic_ostream& seekp(long, int = 0); };
template <class C, class T = char_traits<C>> struct basic_istream : virtual basic_ios<C> { explicit basic_istream(basic_streambuf<C>*); basic_istream(); basic_istream& operator>>(basic_istream& (*)(basic_istream&)); template <class U> basic_istream& operator>>(U&&); int get(); basic_istream& get(C&); basic_istream& getline(C*, long); basic_istream& getline(C*, long, C); int peek(); basic_istream& read(C*, long); basic_istream& ignore(long = 1, int = -1); basic_istream& unget(); basic_istream& putback(C); basic_istream& seekg(long, int = 0); long tellg(); long gcount() const; };
template <class C, class T = char_traits<C>> struct basic_iostream : basic_istream<C>, basic_ostream<C> {};
using ios = basic_ios<char>; using streambuf = basic_streambuf<char>; using ostream = basic_ostream<char>; using istream = basic_istream<char>; using iostream = basic_iostream<char>; using wostream = basic_ostream<wchar_t>; using streamsize = long; using streampos = long; using streamoff = long; template <class C> basic_ostream<C>& operator<<(basic_ostream<C>&, anything);
${[['i', 'istream'], ['o', 'ostream'], ['', 'iostream']].map(([p, b]) => `template <class C, class T = char_traits<C>, class A = allocator<C>> struct basic_${p}stringstream : basic_${b}<C> { basic_${p}stringstream(); explicit basic_${p}stringstream(int); explicit basic_${p}stringstream(const basic_string<C>&, int = 0); basic_string<C> str() const; void str(const basic_string<C>&); }; using ${p}stringstream = basic_${p}stringstream<char>; template <class C, class T = char_traits<C>> struct basic_${p || ''}fstream : basic_${b}<C> { basic_${p}fstream(); explicit basic_${p}fstream(const char*, int = 0); explicit basic_${p}fstream(const string&, int = 0); void open(const char*, int = 0); void open(const string&, int = 0); bool is_open() const; void close(); }; using ${p}fstream = basic_${p}fstream<char>;`).join('\n')}
using wstringstream = basic_stringstream<wchar_t>; extern ostream cout, cerr, clog; extern istream cin; template <class C, class T> basic_ostream<C>& endl(basic_ostream<C, T>&); template <class C, class T> basic_ostream<C>& flush(basic_ostream<C, T>&); template <class C, class T> basic_ostream<C>& ends(basic_ostream<C, T>&); ${list('hex dec oct fixed scientific boolalpha noboolalpha showbase uppercase left right skipws noskipws', (n) => `ios_base& ${n}(ios_base&);`)} anything setw(int); anything setprecision(int); template <class C> anything setfill(C); template <class C> istream& getline(basic_istream<C>&, basic_string<C>&); template <class C> istream& getline(basic_istream<C>&, basic_string<C>&, C);
struct locale { locale(); explicit locale(const char*); static const locale& classic(); string name() const; }; template <class T> const T& use_facet(const locale&); template <class T> bool has_facet(const locale&);
template <class T> struct numeric_limits { static constexpr bool is_specialized = true, is_signed = true, is_integer = true, has_infinity = true, has_quiet_NaN = true, is_iec559 = true; static constexpr int digits = 53, digits10 = 15, max_digits10 = 17, max_exponent = 1024, min_exponent = -1021, radix = 2; static constexpr T min() { return T(); } static constexpr T max() { return T(); } static constexpr T lowest() { return T(); } static constexpr T epsilon() { return T(); } static constexpr T infinity() { return T(); } static constexpr T quiet_NaN() { return T(); } };
template <class T> const T& min(const T&, const T&); template <class T> const T& max(const T&, const T&); template <class T, class F> const T& min(const T&, const T&, F); template <class T, class F> const T& max(const T&, const T&, F); template <class T> T min(initializer_list<T>); template <class T> T max(initializer_list<T>); template <class T> const T& clamp(const T&, const T&, const T&); template <class T> pair<T, T> minmax(const T&, const T&);
${list(ALGORITHMS_SAME, (n) => `template <class I, class... A> I ${n}(I, A&&...);`)}
${list(ALGORITHMS_VOID, (n) => `template <class I, class... A> void ${n}(I&&, A&&...);`)}
${list(ALGORITHMS_BOOL, (n) => `template <class I, class... A> bool ${n}(I, A&&...);`)}
template <class I, class F> F for_each(I, I, F); template <class I, class T> ptrdiff_t count(I, I, const T&); template <class I, class F> ptrdiff_t count_if(I, I, F); template <class I, class T, class... F> T accumulate(I, I, T, F...); template <class I, class J> pair<I, J> mismatch(I, I, J); template <class I, class T> pair<I, I> equal_range(I, I, const T&);
enum memory_order { memory_order_relaxed, memory_order_consume, memory_order_acquire, memory_order_release, memory_order_acq_rel, memory_order_seq_cst }; template <class T> struct atomic { atomic(); constexpr atomic(T); T load(memory_order = memory_order_seq_cst) const; void store(T, memory_order = memory_order_seq_cst); T exchange(T, memory_order = memory_order_seq_cst); bool compare_exchange_strong(T&, T, memory_order = memory_order_seq_cst, memory_order = memory_order_seq_cst); bool compare_exchange_weak(T&, T, memory_order = memory_order_seq_cst, memory_order = memory_order_seq_cst); T fetch_add(ptrdiff_t, memory_order = memory_order_seq_cst); T fetch_sub(ptrdiff_t, memory_order = memory_order_seq_cst); T operator++(); T operator++(int); T operator--(); T operator--(int); T operator+=(T); T operator-=(T); T operator=(T); operator T() const; }; using atomic_bool = atomic<bool>; using atomic_int = atomic<int>; struct atomic_flag { bool test_and_set(memory_order = memory_order_seq_cst); void clear(memory_order = memory_order_seq_cst); }; void atomic_thread_fence(memory_order);
namespace chrono { template <class R, class P = int> struct duration { constexpr duration(); template <class T> constexpr explicit duration(const T&); R count() const; duration operator+(const duration&) const; duration operator-(const duration&) const; bool operator<(const duration&) const; bool operator>(const duration&) const; }; using nanoseconds = duration<long, char>; using microseconds = duration<long, short>; using milliseconds = duration<long, int>; using seconds = duration<long, long>; using minutes = duration<long, float>; using hours = duration<long, double>; template <class C, class D = nanoseconds> struct time_point { D time_since_epoch() const; D operator-(const time_point&) const; template <class E> time_point operator+(const E&) const; bool operator<(const time_point&) const; bool operator>(const time_point&) const; }; struct system_clock { using duration = nanoseconds; using time_point = chrono::time_point<system_clock>; static time_point now(); static time_t to_time_t(const time_point&); static time_point from_time_t(time_t); }; using steady_clock = system_clock; using high_resolution_clock = system_clock; template <class T, class D> T duration_cast(const D&); template <class T, class D> T time_point_cast(const D&); }
struct thread { struct id { bool operator==(const id&) const; }; thread(); template <class F, class... A> explicit thread(F&&, A&&...); void join(); void detach(); bool joinable() const; id get_id() const; static unsigned hardware_concurrency(); }; using jthread = thread; namespace this_thread { thread::id get_id(); void yield(); template <class D> void sleep_for(const D&); template <class D> void sleep_until(const D&); }
struct mutex { void lock(); bool try_lock(); void unlock(); }; struct recursive_mutex : mutex {}; struct timed_mutex : mutex {}; struct shared_mutex : mutex { void lock_shared(); void unlock_shared(); }; struct defer_lock_t {}; extern const defer_lock_t defer_lock; struct adopt_lock_t {}; extern const adopt_lock_t adopt_lock; template <class... M> struct lock_guard { template <class... A> explicit lock_guard(A&&...); }; template <class... A> lock_guard(A&...) -> lock_guard<A...>; template <class... M> using scoped_lock = lock_guard<M...>; template <class M> struct unique_lock { unique_lock(); template <class... A> explicit unique_lock(M&, A&&...); void lock(); void unlock(); bool try_lock(); bool owns_lock() const; }; template <class M> using shared_lock = unique_lock<M>; struct once_flag {}; template <class F, class... A> void call_once(once_flag&, F&&, A&&...); enum class cv_status { no_timeout, timeout }; struct condition_variable { void notify_one(); void notify_all(); template <class L, class... A> void wait(L&, A&&...); template <class L, class D, class... A> bool wait_for(L&, const D&, A&&...); template <class L, class D, class... A> bool wait_until(L&, const D&, A&&...); }; using condition_variable_any = condition_variable;
template <class T> struct future { T get(); void wait() const; bool valid() const; template <class D> int wait_for(const D&) const; }; template <class T> using shared_future = future<T>; template <class T> struct promise { future<T> get_future(); template <class U> void set_value(U&&); void set_value(); void set_exception(exception_ptr); }; enum class launch { async, deferred }; template <class F, class... A> auto async(launch, F&& f, A&&... a) -> future<decltype(f(forward<A>(a)...))>; template <class F, class... A> auto async(F&& f, A&&... a) -> future<decltype(f(forward<A>(a)...))>;
struct mt19937 { mt19937(unsigned = 0); unsigned operator()(); void seed(unsigned); }; using mt19937_64 = mt19937; using default_random_engine = mt19937; struct random_device { unsigned operator()(); }; ${list('uniform_int_distribution uniform_real_distribution normal_distribution', (n) => `template <class T = double> struct ${n} { template <class... A> ${n}(A...); template <class G> T operator()(G&); };`)}
template <class C> struct basic_regex { basic_regex(); template <class... A> explicit basic_regex(A&&...); }; using regex = basic_regex<char>; struct sub_match { string str() const; operator string() const; bool matched; }; struct smatch { sub_match operator[](size_t) const; size_t size() const; string str(size_t = 0) const; }; template <class... A> bool regex_match(A&&...); template <class... A> bool regex_search(A&&...); template <class... A> string regex_replace(A&&...);
namespace filesystem { struct path { path(); template <class T> path(const T&); string string() const; path parent_path() const; path filename() const; path stem() const; path extension() const; bool empty() const; bool is_absolute() const; const char* c_str() const; path& operator/=(const path&); }; path operator/(const path&, const path&); bool exists(const path&); bool is_directory(const path&); bool is_regular_file(const path&); bool create_directories(const path&); bool create_directory(const path&); bool remove(const path&); size_t remove_all(const path&); size_t file_size(const path&); path current_path(); path temp_directory_path(); path absolute(const path&); struct directory_entry { const filesystem::path& path() const; bool is_directory() const; bool is_regular_file() const; }; struct directory_iterator { directory_iterator(); explicit directory_iterator(const path&); const directory_entry* begin() const; const directory_entry* end() const; }; using recursive_directory_iterator = directory_iterator; }
template <class... A> string format(string_view, A&&...); template <class C> struct complex { complex(C = C(), C = C()); C real() const; C imag() const; };
#if __cplusplus >= 202002L
template <class T, class U> concept same_as = is_same_v<T, U>; template <class T, class U> concept convertible_to = is_convertible_v<T, U>; template <class T, class U> concept derived_from = is_base_of_v<U, T>; template <class T> concept integral = is_integral_v<T>; template <class T> concept floating_point = is_floating_point_v<T>; template <class F, class... A> concept invocable = requires(F f, A... a) { f(a...); };
#endif
}
`;

const TEST_LIBRARY = `
#pragma once
#include "cortex_std.h"
namespace testing {
struct Message { template <class T> Message& operator<<(const T&); Message& operator<<(std::ostream& (*)(std::ostream&)); };
struct TestInfo { const char* name() const; const char* test_suite_name() const; }; struct UnitTest { static UnitTest* GetInstance(); const TestInfo* current_test_info() const; int Run(); };
struct Test { virtual ~Test(); virtual void SetUp(); virtual void TearDown(); static void SetUpTestSuite(); static void TearDownTestSuite(); static bool HasFatalFailure(); };
template <class T> struct WithParamInterface { static const T& GetParam(); }; template <class T> struct TestWithParam : Test, WithParamInterface<T> {}; struct Environment { virtual ~Environment(); virtual void SetUp(); virtual void TearDown(); };
struct AssertionResult { explicit AssertionResult(bool); operator bool() const; template <class T> AssertionResult& operator<<(const T&); }; AssertionResult AssertionSuccess(); AssertionResult AssertionFailure();
void InitGoogleTest(int*, char**); void InitGoogleTest(); void InitGoogleMock(int*, char**); std::string TempDir(); template <class... A> std::anything Values(A&&...); template <class A> std::anything ValuesIn(const A&); template <class A> std::anything Range(A, A); std::anything Bool(); template <class... A> std::anything Combine(A&&...); template <class... T> struct Types {};
struct Expectation { template <class... A> Expectation& Times(A&&...); template <class... A> Expectation& WillOnce(A&&...); template <class... A> Expectation& WillRepeatedly(A&&...); template <class... A> Expectation& With(A&&...); template <class... A> Expectation& InSequence(A&&...); Expectation& RetiresOnSaturation(); template <class... A> Expectation& After(A&&...); template <class... A> Expectation& WillByDefault(A&&...); }; extern const std::anything _; template <class T> std::anything Return(T&&); std::anything Return(); template <class T> std::anything Invoke(T&&); template <class T> std::anything Eq(T&&); template <class T> T& NiceMockOf(); template <class T> struct NiceMock : T { using T::T; }; template <class T> struct StrictMock : T { using T::T; }; struct Sequence {}; struct InSequence {};
}
int RUN_ALL_TESTS();
#define CX_CAT2(a, b) a##b
#define CX_CAT(a, b) CX_CAT2(a, b)
#define CX_TEST(base, a, b) struct a##_##b##_Test : base { void TestBody(); }; void a##_##b##_Test::TestBody()
#define TEST(a, b) CX_TEST(::testing::Test, a, b)
#define TEST_F(a, b) CX_TEST(a, a, b)
#define TEST_P(a, b) CX_TEST(a, a, b)
#define TYPED_TEST_SUITE(a, ...) using a##_Types = __VA_ARGS__
#define TYPED_TEST_CASE(a, ...) using a##_Types = __VA_ARGS__
#define TYPED_TEST(a, b) template <class TypeParam> struct a##_##b##_Test : a<TypeParam> { using TestFixture = a<TypeParam>; void TestBody(); }; template <class TypeParam> void a##_##b##_Test<TypeParam>::TestBody()
#define INSTANTIATE_TEST_SUITE_P(p, s, ...) static std::anything p##_##s = __VA_ARGS__
#define INSTANTIATE_TEST_CASE_P(p, s, ...) static std::anything p##_##s = __VA_ARGS__
#define CX_CHECK(...) ::testing::Message() << std::make_tuple(__VA_ARGS__)
#define CX_RUN(...) if (true) { __VA_ARGS__; } else ::testing::Message()
#define SUCCEED() ::testing::Message()
#define FAIL() return void(), (void)::testing::Message()
#define ADD_FAILURE() ::testing::Message()
#define GTEST_SKIP() ::testing::Message()
#define SCOPED_TRACE(...) CX_CHECK(__VA_ARGS__)
${['EXPECT', 'ASSERT']
  .map((kind) =>
    'TRUE FALSE EQ NE LT LE GT GE STREQ STRNE STRCASEEQ FLOAT_EQ DOUBLE_EQ NEAR THAT PRED1 PRED2 PRED_FORMAT1 PRED_FORMAT2'
      .split(' ')
      .map((n) => `#define ${kind}_${n}(...) CX_CHECK(__VA_ARGS__)`)
      .concat(
        `#define ${kind}_THROW(s, ...) CX_RUN(s)`, `#define ${kind}_ANY_THROW(...) CX_RUN(__VA_ARGS__)`, `#define ${kind}_NO_THROW(...) CX_RUN(__VA_ARGS__)`,
        `#define ${kind}_DEATH(s, ...) CX_RUN(s)`, `#define ${kind}_EXIT(s, ...) CX_RUN(s)`, `#define ${kind}_DEATH_IF_SUPPORTED(s, ...) CX_RUN(s)`,
      )
      .join('\n'),
  )
  .join('\n')}
#define EXPECT_CALL(obj, call) ((obj).call, ::testing::Expectation())
#define ON_CALL(obj, call) ((obj).call, ::testing::Expectation())
#define CX_ARGS(...) __VA_ARGS__
#define MOCK_METHOD(ret, name, args, ...) CX_ARGS ret name args
`;

const CATCH_LIBRARY = `
#pragma once
#include "cortex_std.h"
struct Approx { template <class T> explicit Approx(const T&); Approx& epsilon(double); Approx& margin(double); }; template <class T> bool operator==(const T&, const Approx&); namespace Catch { using ::Approx; } namespace doctest { using ::Approx; }
#define CX_CAT2(a, b) a##b
#define CX_CAT(a, b) CX_CAT2(a, b)
#define TEST_CASE(...) static void CX_CAT(cx_case_, __COUNTER__)()
#define SCENARIO(...) TEST_CASE(__VA_ARGS__)
#define TEST_CASE_METHOD(base, ...) CX_CASE_METHOD(base, CX_CAT(cx_case_, __COUNTER__))
#define TEST_CASE_FIXTURE(base, ...) TEST_CASE_METHOD(base)
#define CX_CASE_METHOD(base, id) struct id : base { void run(); }; void id::run()
#define TEST_SUITE(...) namespace
${list('SECTION SUBCASE GIVEN WHEN THEN AND_WHEN AND_THEN DYNAMIC_SECTION', (n) => `#define ${n}(...) if (true)`)}
${list('REQUIRE CHECK REQUIRE_FALSE CHECK_FALSE REQUIRE_NOTHROW CHECK_NOTHROW REQUIRE_THROWS CHECK_THROWS REQUIRE_THAT CHECK_THAT REQUIRE_EQ CHECK_EQ REQUIRE_NE CHECK_NE STATIC_REQUIRE WARN INFO CAPTURE MESSAGE FAIL SUCCEED', (n) => `#define ${n}(...) ((void)0, __VA_ARGS__)`)}
#define REQUIRE_THROWS_AS(e, ...) ((void)(e))
#define CHECK_THROWS_AS(e, ...) ((void)(e))
#define REQUIRE_THROWS_WITH(e, ...) ((void)(e))
#define CHECK_THROWS_WITH(e, ...) ((void)(e))
`;

const C_HEADERS = 'assert ctype errno fcntl float_ inttypes limits_ locale math setjmp signal stdint stdio stdlib string strings time unistd wchar wctype dirent pthread semaphore dlfcn poll netdb syslog termios libgen getopt sys/types sys/stat sys/time sys/mman sys/socket sys/wait sys/resource sys/ioctl sys/select sys/un sys/file sys/param sys/uio netinet/in netinet/tcp arpa/inet';
const CPP_HEADERS = 'algorithm any array atomic barrier bit bitset cassert cctype cerrno cfloat charconv chrono cinttypes climits clocale cmath codecvt compare complex concepts condition_variable coroutine csetjmp csignal cstdarg cstddef cstdint cstdio cstdlib cstring ctime cwchar cwctype deque exception execution expected filesystem format forward_list fstream functional future initializer_list iomanip ios iosfwd iostream istream iterator latch limits list locale map memory memory_resource mutex new numbers numeric optional ostream print queue random ranges ratio regex scoped_allocator semaphore set shared_mutex source_location span sstream stack stdexcept stop_token streambuf string string_view strstream system_error thread tuple type_traits typeindex typeinfo unordered_map unordered_set utility valarray variant vector version cxxabi.h';

/** Header path to content, to be placed on the include path after the repository's own folders. */
export function cppLibraryHeaders(): Map<string, string> {
  const headers = new Map([['cortex_c.h', C_LIBRARY], ['cortex_std.h', CPP_LIBRARY], ['cortex_test.h', TEST_LIBRARY], ['cortex_catch.h', CATCH_LIBRARY]]);
  // limits.h and float.h come with clang itself.
  for (const name of C_HEADERS.split(' ')) if (!name.endsWith('_')) headers.set(`${name}.h`, '#include "cortex_c.h"\n');
  for (const name of CPP_HEADERS.split(' ')) headers.set(name, '#include "cortex_std.h"\n');
  for (const name of ['gtest/gtest.h', 'gmock/gmock.h', 'gtest/gtest-death-test.h', 'gmock/gmock-matchers.h']) headers.set(name, '#include "cortex_test.h"\n');
  for (const name of ['catch.hpp', 'catch2/catch.hpp', 'catch2/catch_all.hpp', 'catch2/catch_test_macros.hpp', 'catch2/catch_approx.hpp', 'doctest.h', 'doctest/doctest.h']) headers.set(name, '#include "cortex_catch.h"\n');
  return headers;
}
