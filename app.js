// app.js

// Una tarea
const Todo = ({
  id = crypto.randomUUID(),
  title,
  description = "",
  dueDate = null,
  priority = "normal",
  notes = "",
  checklist = [],
  done = false
}) => {
  let _done = !!done;
  const toggleDone = () => { _done = !_done; };

  return {
    id, title, description, dueDate, priority, notes, checklist,
    get done() { return _done; },
    toggleDone,
  };
};

// Un proyecto con un array de todos
const Project = (name, id = crypto.randomUUID()) => {
  const _id = id;
  const todos = [];

  const addTodo = (todo) => { todos.push(todo); return todo; };
  const removeTodo = (todoId) => {
    const i = todos.findIndex(t => t.id === todoId);
    if (i !== -1) todos.splice(i, 1);
  };
  const getTodos = () => todos;

  return { id: _id, name, addTodo, removeTodo, getTodos };
};

// Controlador principal (una sola instancia)
const AppController = (() => {
  const STORAGE_KEY = 'todo-app:v1';
  
  const projects = [];
  let activeProjectId = null;

  // *** Projects ***
  const addProject = (name) => {
    const p = Project(name);
    projects.push(p);
    if (!activeProjectId) activeProjectId = p.id; // primer proyecto será activo
    save();
    return p;
  };

  const removeProject = (projectId) => {
    const i = projects.findIndex(p => p.id === projectId);
    if (i !== -1) {
      projects.splice(i, 1);
      if (activeProjectId === projectId) activeProjectId = projects[0]?.id ?? null;
      save();
    }
  };

  const getProjects = () => projects;
  const setActiveProject = (projectId) => { activeProjectId = projectId; save(); };
  const getActiveProject = () => projects.find(p => p.id === activeProjectId) ?? null;

  // *** Todos ***
  const addTodoToProject = (projectId, data) => {
    const p = projects.find(p => p.id === projectId);
    if (!p) return null;
    const todo = Todo(data);
    p.addTodo(todo);
    save();
    return todo;
  };

  const toggleTodo = (projectId, todoId) => {
    const p = projects.find(p => p.id === projectId);
    if (!p) return;
    const t = p.getTodos().find(t => t.id === todoId);
    if (t) {
      t.toggleDone();
      save();
    }
  };

  const removeTodo = (projectId, todoId) => {
    const p = projects.find(p => p.id === projectId);
    if (p) {
      p.removeTodo(todoId);
      save();
    }
  };

  // Helpers para depurar en consola
  const print = () => {
    console.log("Projects:");
    projects.forEach(p => {
      console.log(`- ${p.name} (${p.id === activeProjectId ? "active" : "idle"})`);
      p.getTodos().forEach(t => {
        console.log(`   • [${t.done ? "x" : " "}] ${t.title} (${t.priority}) due:${t.dueDate ?? "-"}`);
      });
    });
  };

  function serialize() {
    const data = {
      activeProjectId,
      projects: projects.map(p => ({
        id: p.id,
        name: p.name,
        todos: p.getTodos().map(t => ({
          id: t.id,
          title: t.title,
          description: t.description,
          dueDate: t.dueDate,
          priotiy: t.priority,
          notes: t.notes,
          checklist: t.checklist,
          done: t.done
        }))
      }))
    };
    return JSON.stringify(data);
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, serialize());
    } catch (e) {
      console.warn('Persistencia falló: ', e);
    }
  }

  function load () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;

      const data = JSON.parse(raw);

      //Vaciar estado actual
      projects.length = 0;
      (data.projects || []).forEach(p => {
        const proj = Project(p.name, p.id);
        (p.todos || []).forEach( t => {
          proj.addTodo(Todo(t));
        });
        projects.push(proj);
      });
    activeProjectId = data.activeProjectId && projects.some(p => p.id === data.activeProjectId)
      ? data.activeProjectId
      : projects[0]?.id ?? null;

    return true;
    } catch (e) {
      console.warn('Carga falló, limpiando almacenamiento:', e);
      localStorage.removeItem(STORAGE_KEY);
      return false;
    }
  }

  if (!load()) {
    // Crea un proyecto por defecto
    addProject("Default");
  }
  return {
    // projects
    addProject, removeProject, getProjects, setActiveProject, getActiveProject,
    // todos
    addTodoToProject, toggleTodo, removeTodo,
    // debug
    print,

    _save: save, _load: load
  };
})();

// --- Display / DOM Controller (IIFE) ---
const DisplayController = (() => {
  // cache DOM
  const projectListEl = document.querySelector('#projectList');
  const projectForm   = document.querySelector('#projectForm');

  const activeProjectNameEl = document.querySelector('#activeProjectName');
  const todoListEl    = document.querySelector('#todoList');
  const todoForm      = document.querySelector('#todoForm');

  // Render projects in sidebar
  function renderProjects() {
    const projects = AppController.getProjects();
    const active   = AppController.getActiveProject();

    projectListEl.innerHTML = '';
    projects.forEach(p => {
      const li = document.createElement('li');
      li.dataset.id = p.id;
      if (active && active.id === p.id) li.classList.add('active');

      const name = document.createElement('span');
      name.textContent = p.name;
      name.style.cursor = 'pointer';
      name.addEventListener('click', () => {
        AppController.setActiveProject(p.id);
        renderAll();
      });

      const del = document.createElement('button');
      del.textContent = '🗑';
      del.title = 'Delete project';
      del.addEventListener('click', () => {
        AppController.removeProject(p.id);
        renderAll();
      });

      li.append(name, del);
      projectListEl.appendChild(li);
    });
  }

  // Render todos of the active project
  function renderTodos() {
    const active = AppController.getActiveProject();
    todoListEl.innerHTML = '';

    if (!active) {
      activeProjectNameEl.textContent = 'Todos';
      return;
    }

    activeProjectNameEl.textContent = `Project: ${active.name}`;

    active.getTodos().forEach(t => {
      const li = document.createElement('li');
      li.dataset.id = t.id;

      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '8px';

      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = t.done;
      toggle.addEventListener('change', () => {
        AppController.toggleTodo(active.id, t.id);
        renderTodos();
      });

      const title = document.createElement('span');
      title.textContent = t.title;
      title.className = 'todo-title' + (t.done ? ' done' : '');

      const badge = document.createElement('span');
      badge.className = `badge ${t.priority}`;
      badge.textContent = t.priority;

      left.append(toggle, title, badge);

      const right = document.createElement('div');
      const due = document.createElement('span');
      due.textContent = t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '';
      due.style.marginRight = '8px';

      const del = document.createElement('button');
      del.textContent = '🗑';
      del.title = 'Delete todo';
      del.addEventListener('click', () => {
        AppController.removeTodo(active.id, t.id);
        renderTodos();
      });

      right.append(due, del);
      li.append(left, right);
      todoListEl.appendChild(li);
    });
  }

  function renderAll() {
    renderProjects();
    renderTodos();
  }

  // Forms
  projectForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = projectForm.name.value.trim();
    if (!name) return;
    AppController.addProject(name);
    projectForm.reset();
    renderProjects();
  });

  todoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const active = AppController.getActiveProject();
    if (!active) return;

    const title = todoForm.title.value.trim();
    const dueDate = todoForm.dueDate.value || null;
    const priority = todoForm.priority.value;

    if (!title) return;

    AppController.addTodoToProject(active.id, { title, dueDate, priority });
    todoForm.reset();
    renderTodos();
  });

  function init() {
    renderAll(); // primer pintado
  }

  return { init };
})();







// Inicia UI
DisplayController.init();
