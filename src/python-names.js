// Standard library of Python 3.14, plus modules that older versions had.
export const STDLIB = new Set(`
  __future__ _abc _aix_support _android_support _apple_support _ast _ast_unparse _asyncio _bisect _blake2 _bz2 _codecs _codecs_cn _codecs_hk
  _codecs_iso2022 _codecs_jp _codecs_kr _codecs_tw _collections _collections_abc _colorize _compat_pickle _contextvars _csv _ctypes _curses
  _curses_panel _datetime _dbm _decimal _elementtree _frozen_importlib _frozen_importlib_external _functools _gdbm _hashlib _heapq _hmac _imp
  _interpchannels _interpqueues _interpreters _io _ios_support _json _locale _lsprof _lzma _markupbase _md5 _multibytecodec _multiprocessing _opcode
  _opcode_metadata _operator _osx_support _overlapped _pickle _posixshmem _posixsubprocess _py_abc _py_warnings _pydatetime _pydecimal _pyio _pylong
  _pyrepl _queue _random _remote_debugging _scproxy _sha1 _sha2 _sha3 _signal _sitebuiltins _socket _sqlite3 _sre _ssl _stat _statistics _string
  _strptime _struct _suggestions _symtable _sysconfig _thread _threading_local _tkinter _tokenize _tracemalloc _types _typeshed _typing _uuid _warnings
  _weakref _weakrefset _winapi _wmi _zoneinfo _zstd abc aifc annotationlib antigravity argparse array ast asynchat asyncio asyncore atexit audioop
  base64 bdb binascii binhex bisect builtins bz2 cProfile calendar cgi cgitb chunk cmath cmd code codecs codeop collections colorsys compileall
  compression concurrent configparser contextlib contextvars copy copyreg crypt csv ctypes curses dataclasses datetime dbm decimal difflib dis distutils
  doctest dummy_threading email encodings ensurepip enum errno faulthandler fcntl filecmp fileinput fnmatch formatter fractions ftplib functools gc
  genericpath getopt getpass gettext glob graphlib grp gzip hashlib heapq hmac html http idlelib imaplib imghdr imp importlib inspect io ipaddress
  itertools json keyword lib2to3 linecache locale logging lzma macpath mailbox marshal math mimetypes mmap modulefinder msilib msvcrt multiprocessing
  netrc nis nntplib nt ntpath nturl2path numbers opcode operator optparse os ossaudiodev parser pathlib pdb pickle pickletools pipes pkgutil platform
  plistlib poplib posix posixpath pprint profile pstats pty pwd py_compile pyclbr pydoc pydoc_data pyexpat queue quopri random re readline reprlib
  resource rlcompleter runpy sched secrets select selectors shelve shlex shutil signal site smtpd smtplib sndhdr socket socketserver spwd sqlite3
  sre_compile sre_constants sre_parse ssl stat statistics string stringprep struct subprocess sunau symbol symtable sys sysconfig syslog tabnanny
  tarfile telnetlib tempfile termios test textwrap this threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty turtle
  turtledemo types typing unicodedata unittest urllib uu uuid venv warnings wave weakref webbrowser winreg winsound wsgiref xdrlib xml xmlrpc zipapp
  zipfile zipimport zlib zoneinfo
`.trim().split(/\s+/));

// Import name -> distribution name(s), where they differ.
export const DISTRIBUTIONS = {
  attr: ['attrs'], bs4: ['beautifulsoup4', 'bs4'], cv2: ['opencv-python', 'opencv-python-headless', 'opencv-contrib-python', 'opencv-contrib-python-headless'],
  PIL: ['pillow'], yaml: ['pyyaml'], sklearn: ['scikit-learn'], skimage: ['scikit-image'], skopt: ['scikit-optimize'], dateutil: ['python-dateutil'], dotenv: ['python-dotenv'],
  Crypto: ['pycryptodome', 'pycrypto'], Cryptodome: ['pycryptodomex'], OpenSSL: ['pyopenssl'], jwt: ['pyjwt'], jose: ['python-jose', 'jose'], docx: ['python-docx'], pptx: ['python-pptx'],
  magic: ['python-magic', 'python-magic-bin'], serial: ['pyserial'], usb: ['pyusb'], zmq: ['pyzmq'], git: ['gitpython'], github: ['pygithub'], gitlab: ['python-gitlab'], telegram: ['python-telegram-bot'],
  discord: ['discord-py', 'py-cord', 'nextcord'], MySQLdb: ['mysqlclient'], mysql: ['mysql-connector-python', 'mysql-connector'], psycopg2: ['psycopg2-binary', 'psycopg2'], psycopg: ['psycopg', 'psycopg-binary'],
  ldap: ['python-ldap'], memcache: ['python-memcached'], markdown: ['markdown'], multipart: ['python-multipart'], slugify: ['python-slugify'], barcode: ['python-barcode'], levenshtein: ['levenshtein', 'python-levenshtein'],
  Levenshtein: ['levenshtein', 'python-levenshtein'], socketio: ['python-socketio'], engineio: ['python-engineio'], decouple: ['python-decouple'], consul: ['python-consul'], rest_framework: ['djangorestframework'],
  rest_framework_simplejwt: ['djangorestframework-simplejwt'], corsheaders: ['django-cors-headers'], environ: ['django-environ', 'environ-config'], debug_toolbar: ['django-debug-toolbar'], storages: ['django-storages'],
  allauth: ['django-allauth'], crispy_forms: ['django-crispy-forms'], django_filters: ['django-filter'], flask_sqlalchemy: ['flask-sqlalchemy'], flask_cors: ['flask-cors'], flask_login: ['flask-login'],
  jinja2: ['jinja2'], faiss: ['faiss-cpu', 'faiss-gpu'], fitz: ['pymupdf'], pymupdf: ['pymupdf'], umap: ['umap-learn'], tensorflow: ['tensorflow', 'tensorflow-cpu', 'tf-nightly', 'tensorflow-macos'],
  tflite_runtime: ['tflite-runtime'], google: ['google'], 'google.protobuf': ['protobuf'], 'google.generativeai': ['google-generativeai'], 'google.genai': ['google-genai'], 'google.auth': ['google-auth'],
  'google.oauth2': ['google-auth'], googleapiclient: ['google-api-python-client'], google_auth_oauthlib: ['google-auth-oauthlib'], grpc: ['grpcio'], grpc_tools: ['grpcio-tools'], pkg_resources: ['setuptools'],
  win32api: ['pywin32'], win32con: ['pywin32'], win32gui: ['pywin32'], win32com: ['pywin32'], pythoncom: ['pywin32'], win32file: ['pywin32'], wx: ['wxpython'], gi: ['pygobject'], cairo: ['pycairo'],
  Xlib: ['python-xlib'], bluetooth: ['pybluez'], smbus: ['smbus', 'smbus2'], RPi: ['rpi-gpio', 'rpi-lgpio'], nacl: ['pynacl'], naclient: ['pynacl'], snappy: ['python-snappy'], lz4: ['lz4'], ruamel: ['ruamel-yaml'],
  pywt: ['pywavelets'], osgeo: ['gdal'], shapefile: ['pyshp'], igraph: ['python-igraph', 'igraph'], community: ['python-louvain'], Bio: ['biopython'], rdkit: ['rdkit', 'rdkit-pypi'], sentence_transformers: ['sentence-transformers'],
  pytorch_lightning: ['pytorch-lightning', 'lightning'], lightning: ['lightning', 'pytorch-lightning'], speech_recognition: ['speechrecognition'], pyaudio: ['pyaudio'], gtts: ['gtts'], whisper: ['openai-whisper'],
  tiktoken: ['tiktoken'], tavily: ['tavily-python'], pinecone: ['pinecone', 'pinecone-client'], qdrant_client: ['qdrant-client'], chromadb: ['chromadb', 'chromadb-client'], weaviate: ['weaviate-client'],
  langchain_core: ['langchain-core', 'langchain'], elasticsearch: ['elasticsearch', 'elasticsearch7', 'elasticsearch8'], kafka: ['kafka-python', 'kafka-python-ng'], confluent_kafka: ['confluent-kafka'], pika: ['pika'],
  nmap: ['python-nmap'], whois: ['python-whois', 'whois'], scapy: ['scapy'], html2text: ['html2text'], readability: ['readability-lxml'], feedparser: ['feedparser'], pyrogram: ['pyrogram', 'kurigram'], aiogram: ['aiogram'],
  OpenGL: ['pyopengl'], glfw: ['glfw'], ffmpeg: ['ffmpeg-python', 'python-ffmpeg'], moviepy: ['moviepy'], mpl_toolkits: ['matplotlib'], pylab: ['matplotlib'], IPython: ['ipython'], ipywidgets: ['ipywidgets'],
  CoreFoundation: ['pyobjc-framework-cocoa', 'pyobjc'], Foundation: ['pyobjc-framework-cocoa', 'pyobjc'], objc: ['pyobjc-core', 'pyobjc'],
  stdnum: ['python-stdnum'], phonenumbers: ['phonenumbers', 'phonenumberslite'], pyximport: ['cython'], Cython: ['cython'], graphviz: ['graphviz'], pydot: ['pydot'], unidiff: ['unidiff'], ulid: ['python-ulid', 'ulid-py'],
  jsonrpc: ['json-rpc', 'python-jsonrpc-server'], pythonjsonlogger: ['python-json-logger'], keycloak: ['python-keycloak'], pyrebase: ['pyrebase4', 'pyrebase'], firebase_admin: ['firebase-admin'], steam: ['steam'],
  sqlalchemy_utils: ['sqlalchemy-utils'], webview: ['pywebview'], pysqlite2: ['pysqlite'], async_timeout: ['async-timeout'], aws_cdk: ['aws-cdk-lib'], airflow: ['apache-airflow'], pyspark: ['pyspark'], ibm_db: ['ibm-db'],
  _pytest: ['pytest'], openai: ['openai'], agents: ['openai-agents'], mcp: ['mcp'], pwn: ['pwntools'], sksparse: ['scikit-sparse'], pyautogui: ['pyautogui'], Quartz: ['pyobjc-framework-quartz', 'pyobjc'], AppKit: ['pyobjc-framework-cocoa', 'pyobjc'],
};

// Packages that share one top-level name: google.cloud.storage comes from google-cloud-storage.
export const NAMESPACES = new Set(['google', 'azure', 'opentelemetry', 'ruamel', 'zope', 'jaraco', 'sphinxcontrib', 'backports', 'plone', 'aws_cdk', 'airflow', 'llama_index']);

// Packages that people import without declaring them, because another declared one installs them.
export const COMES_WITH = {
  fastapi: ['starlette', 'pydantic', 'anyio', 'typing_extensions'], flask: ['werkzeug', 'jinja2', 'click', 'markupsafe', 'itsdangerous', 'blinker'], requests: ['urllib3', 'certifi', 'idna', 'charset_normalizer'],
  httpx: ['httpcore', 'anyio', 'certifi', 'idna'], pandas: ['numpy', 'dateutil', 'pytz'], matplotlib: ['numpy', 'PIL', 'cycler', 'dateutil'], scipy: ['numpy'], 'scikit-learn': ['numpy', 'scipy', 'joblib'],
  torch: ['numpy', 'typing_extensions'], aiohttp: ['yarl', 'multidict', 'attr'], pytest: ['pluggy', 'iniconfig'], pydantic: ['pydantic_core', 'typing_extensions', 'annotated_types'], django: ['asgiref', 'sqlparse'],
  sqlalchemy: ['greenlet', 'typing_extensions'], boto3: ['botocore', 's3transfer', 'jmespath'], transformers: ['tokenizers', 'huggingface_hub', 'numpy'], jupyter: ['IPython', 'ipywidgets', 'notebook'], uvicorn: ['h11', 'click'],
  langchain: ['langchain_core', 'pydantic'], openai: ['httpx', 'pydantic', 'typing_extensions'], anthropic: ['httpx', 'pydantic', 'typing_extensions'], selenium: ['urllib3'], beautifulsoup4: ['soupsieve'], rich: ['pygments'], typer: ['click', 'rich'],
};

export const ALWAYS_THERE = new Set(['setuptools', 'pip', 'wheel', 'pkg_resources', '_distutils_hack', 'site', 'sitecustomize']);

// Provided by the program that runs the script.
export const HOSTED = new Set(['bpy', 'bmesh', 'mathutils', 'maya', 'hou', 'nuke', 'unreal', 'idaapi', 'idautils', 'idc', 'gdb', 'lldb', 'js', 'pyodide', 'machine', 'micropython', 'dbutils', 'sublime', 'sublime_plugin', 'NatronEngine', 'krita', 'FreeCAD', 'substance_painter']);
